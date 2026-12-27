import { Client, ReconnectionTimeMode, type IMessage, type StompSubscription } from '@stomp/stompjs'
import SockJS from 'sockjs-client'
import { doRefresh } from '@/api/client'
import { nfcDeep } from '@/lib/text'
import { useAuthStore } from '@/store/auth'

// Theo spec docs/websocket-stomp.txt + api-summary:
//  - Endpoint SockJS: <host>/api/v1/ws (verified live 2026-12: backend CHỈ nói SockJS —
//    bare /ws handshake trả 400, /ws/info trả SockJS JSON, /ws/websocket upgrade 101)
//  - CONNECT headers: Authorization Bearer <jwt>; Publish: /app/chat.send | chat.read | chat.typing
//  - Subscribe: /user/queue/messages (tin 1-1 + read receipt), /topic/conversations.{id} (typing, nhóm)

export interface ChatSocketHandlers {
  onMessage?: (payload: unknown, raw: IMessage) => void
  // Topic hội thoại: typing VÀ tin nhắn nhóm
  onTopic?: (payload: unknown, raw: IMessage) => void
  onConnect?: () => void
  onDisconnect?: () => void
  onError?: (err: unknown) => void
}

// Vercel serverless không nâng cấp được WebSocket + backend chặn CORS mọi origin lạ (403, verified live:
// chỉ localhost:5173 được whitelist) → kết nối trực tiếp từ production không thể.
// Hướng đi đúng đã probe end-to-end: SockJS transport xhr-polling đi qua same-origin serverless proxy
// (open frame / xhr_send / long-poll / heartbeat đều qua được). Bật bằng VITE_WS_POLLING=1
// (set sẵn trong vercel.json build.env cho deploy Vercel; docker/nginx không set nên vẫn websocket thật).
const FORCE_POLLING = import.meta.env.VITE_WS_POLLING === '1'

function socketHttpUrl(): string {
  // SockJS nhận http(s) URL — client tự nối /info, /websocket... vào sau.
  // Khi FORCE_POLLING: bắt buộc same-origin qua proxy — VITE_WS_URL trỏ thẳng backend sẽ dính CORS 403.
  if (!FORCE_POLLING) {
    const explicit: string | undefined = import.meta.env.VITE_WS_URL
    if (explicit) return explicit
  }
  const base: string = import.meta.env.VITE_API_BASE || '/api/v1'
  if (base.startsWith('http') && !FORCE_POLLING) return `${base}/ws`
  return `${location.origin}/api/v1/ws`
}

function unwrap(body: string): unknown {
  try {
    const parsed = nfcDeep(JSON.parse(body))
    // Backend có thể bọc envelope {code,message,data} hoặc gửi raw DTO
    return parsed && typeof parsed === 'object' && 'data' in parsed && 'code' in parsed ? parsed.data : parsed
  } catch {
    return body
  }
}

// Token hết hạn (hoặc còn < 60s)? Không đọc được exp thì coi như còn hạn.
function isExpiring(token: string): boolean {
  try {
    const part = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')
    const { exp } = JSON.parse(atob(part)) as { exp?: number }
    return typeof exp === 'number' && exp * 1000 < Date.now() + 60_000
  } catch {
    return false
  }
}

const HANDSHAKE_TIMEOUT = 8_000
const FORCED_REFRESH_GAP = 60_000

function createChatClient(handlers: ChatSocketHandlers): Client {
  // Probe live 2026-12-28: token hỏng/hết hạn thì backend IM LẶNG — không CONNECTED, không ERROR,
  // không đóng socket. Vì vậy phải (1) lấy token mới trước MỖI lần nối, (2) tự đặt timeout bắt tay,
  // (3) bắt tay hụt thì lần sau ép refresh token dù exp trông vẫn còn hạn.
  let handshakeFailed = false
  let lastForcedRefresh = 0
  const client = new Client({
    // Backend chỉ hỗ trợ SockJS — không dùng brokerURL thuần được (handshake 400)
    // FORCE_POLLING: ép xhr-polling duy nhất — websocket/streaming không qua được serverless proxy
    webSocketFactory: () =>
      new SockJS(socketHttpUrl(), null, FORCE_POLLING ? { transports: ['xhr-polling'] } : undefined) as unknown as WebSocket,
    connectionTimeout: HANDSHAKE_TIMEOUT,
    beforeConnect: async (c) => {
      let token = useAuthStore.getState().accessToken ?? ''
      const force = handshakeFailed && Date.now() - lastForcedRefresh > FORCED_REFRESH_GAP
      if (force || isExpiring(token)) {
        if (force) lastForcedRefresh = Date.now()
        try {
          token = await doRefresh()
        } catch (e) {
          // Không ném tiếp: stompjs sẽ dừng hẳn việc nối lại nếu beforeConnect reject
          handlers.onError?.(e)
        }
      }
      // Đã bị đăng xuất -> ngừng nối
      if (!useAuthStore.getState().accessToken) {
        void c.deactivate()
        return
      }
      handshakeFailed = true // onConnect sẽ xoá cờ
      c.connectHeaders = { Authorization: `Bearer ${token}` }
    },
    // Rớt mạng: thử lại sau 0,5 giây, hỏng tiếp thì giãn dần để không dồn tải lên server
    reconnectDelay: 500,
    maxReconnectDelay: 15_000,
    reconnectTimeMode: ReconnectionTimeMode.EXPONENTIAL,
    heartbeatIncoming: 10000,
    heartbeatOutgoing: 10000,
  })

  client.onConnect = () => {
    handshakeFailed = false
    client.subscribe('/user/queue/messages', (msg) => handlers.onMessage?.(unwrap(msg.body), msg))
    handlers.onConnect?.()
  }
  // onDisconnect chỉ chạy khi ngắt chủ động; rớt mạng chỉ báo qua onWebSocketClose
  client.onWebSocketClose = () => handlers.onDisconnect?.()
  client.onStompError = (f) => handlers.onError?.(f)
  client.onWebSocketError = (e) => handlers.onError?.(e)

  client.activate()
  return client
}

// ---- Kết nối dùng chung ----
// Bắt tay qua proxy mất khoảng 3 giây, nên cả app dùng 1 kết nối và giữ lại khi chuyển hội thoại.
// Không ai dùng nữa thì đợi LINGER rồi mới ngắt, để không giữ long-poll vô ích.
const LINGER = 60_000
interface Member {
  handlers: ChatSocketHandlers
  conversationId?: number
}
const members = new Set<Member>()
const topics = new Map<number, StompSubscription>()
let shared: Client | null = null
let sharedUser: number | undefined
let lingerTimer: ReturnType<typeof setTimeout> | undefined

function syncTopics() {
  if (!shared?.connected) return
  const wanted = new Set([...members].map((m) => m.conversationId).filter((id): id is number => !!id))
  for (const [id, sub] of topics) {
    if (wanted.has(id)) continue
    sub.unsubscribe()
    topics.delete(id)
  }
  for (const id of wanted) {
    if (topics.has(id)) continue
    topics.set(
      id,
      shared.subscribe(`/topic/conversations.${id}`, (msg) => {
        const payload = unwrap(msg.body)
        for (const m of [...members]) if (m.conversationId === id) m.handlers.onTopic?.(payload, msg)
      }),
    )
  }
}

function stopShared() {
  clearTimeout(lingerTimer)
  topics.clear()
  const c = shared
  shared = null
  void c?.deactivate()
}

function ensureShared(): Client {
  const uid = useAuthStore.getState().user?.user_id
  if (shared && (sharedUser !== uid || !shared.active)) stopShared()
  if (!shared) {
    sharedUser = uid
    const mine: Client = createChatClient({
      onMessage: (p, raw) => [...members].forEach((m) => m.handlers.onMessage?.(p, raw)),
      onConnect: () => {
        if (shared !== mine) return
        topics.clear()
        syncTopics()
        ;[...members].forEach((m) => m.handlers.onConnect?.())
      },
      onDisconnect: () => {
        if (shared !== mine) return
        topics.clear()
        ;[...members].forEach((m) => m.handlers.onDisconnect?.())
      },
      onError: (e) => [...members].forEach((m) => m.handlers.onError?.(e)),
    })
    shared = mine
  }
  return shared
}

// Đăng xuất hoặc đổi tài khoản: ngắt ngay, không để tài khoản sau dùng kết nối của tài khoản trước
useAuthStore.subscribe((s) => {
  if (shared && s.user?.user_id !== sharedUser) stopShared()
})

// Vào chat. conversationId bỏ trống = chỉ nối sẵn (trang danh sách). Trả về client và hàm rời.
export function joinChat(handlers: ChatSocketHandlers, conversationId?: number) {
  clearTimeout(lingerTimer)
  const member: Member = { handlers, conversationId }
  members.add(member)
  const client = ensureShared()
  if (client.connected) {
    syncTopics()
    // Gọi sau khi nơi gọi đã nhận được client
    queueMicrotask(() => members.has(member) && client.connected && handlers.onConnect?.())
  }
  return {
    client,
    leave: () => {
      members.delete(member)
      syncTopics()
      if (members.size === 0) {
        clearTimeout(lingerTimer)
        lingerTimer = setTimeout(stopShared, LINGER)
      }
    },
  }
}

export function chatSend(client: Client, body: Record<string, unknown>) {
  client.publish({ destination: '/app/chat.send', body: JSON.stringify(body) })
}

export function chatRead(client: Client, conversation_id: number, last_read_message_id: number) {
  client.publish({
    destination: '/app/chat.read',
    body: JSON.stringify({ conversation_id, last_read_message_id }),
  })
}

export function chatTyping(client: Client, conversation_id: number, is_typing: boolean) {
  client.publish({
    destination: '/app/chat.typing',
    body: JSON.stringify({ conversation_id, is_typing }),
  })
}
