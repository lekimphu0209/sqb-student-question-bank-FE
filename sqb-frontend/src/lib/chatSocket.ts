import { Client, type IMessage } from '@stomp/stompjs'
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

export function createChatClient(handlers: ChatSocketHandlers, conversationId?: number | string): Client {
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
    reconnectDelay: 3000,
    heartbeatIncoming: 10000,
    heartbeatOutgoing: 10000,
  })

  client.onConnect = () => {
    handshakeFailed = false
    client.subscribe('/user/queue/messages', (msg) => handlers.onMessage?.(unwrap(msg.body), msg))
    if (conversationId) {
      client.subscribe(`/topic/conversations.${conversationId}`, (msg) => handlers.onTopic?.(unwrap(msg.body), msg))
    }
    handlers.onConnect?.()
  }
  // onDisconnect chỉ chạy khi ngắt chủ động; rớt mạng chỉ báo qua onWebSocketClose
  client.onWebSocketClose = () => handlers.onDisconnect?.()
  client.onStompError = (f) => handlers.onError?.(f)
  client.onWebSocketError = (e) => handlers.onError?.(e)

  client.activate()
  return client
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
