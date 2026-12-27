import { Client, type IMessage } from '@stomp/stompjs'
import SockJS from 'sockjs-client'
import { useAuthStore } from '@/store/auth'

// Theo spec docs/websocket-stomp.txt + api-summary:
//  - Endpoint SockJS: <host>/api/v1/ws (verified live 2026-12: backend CHỈ nói SockJS —
//    bare /ws handshake trả 400, /ws/info trả SockJS JSON, /ws/websocket upgrade 101)
//  - CONNECT headers: Authorization Bearer <jwt>; Publish: /app/chat.send | chat.read | chat.typing
//  - Subscribe: /user/queue/messages (tin 1-1 + read receipt), /topic/conversations.{id} (typing, nhóm)

export interface ChatSocketHandlers {
  onMessage?: (payload: unknown, raw: IMessage) => void
  onTyping?: (payload: unknown, raw: IMessage) => void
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
    const parsed = JSON.parse(body)
    // Backend có thể bọc envelope {code,message,data} hoặc gửi raw DTO
    return parsed && typeof parsed === 'object' && 'data' in parsed && 'code' in parsed ? parsed.data : parsed
  } catch {
    return body
  }
}

export function createChatClient(handlers: ChatSocketHandlers, conversationId?: number | string): Client {
  const client = new Client({
    // Backend chỉ hỗ trợ SockJS — không dùng brokerURL thuần được (handshake 400)
    // FORCE_POLLING: ép xhr-polling duy nhất — websocket/streaming không qua được serverless proxy
    webSocketFactory: () =>
      new SockJS(socketHttpUrl(), null, FORCE_POLLING ? { transports: ['xhr-polling'] } : undefined) as unknown as WebSocket,
    reconnectDelay: 5000,
    heartbeatIncoming: 10000,
    heartbeatOutgoing: 10000,
  })

  // Đọc token mới nhất ở MỖI lần (re)connect — token có thể đã được refresh từ lúc mở chat
  client.beforeConnect = () => {
    client.connectHeaders = { Authorization: `Bearer ${useAuthStore.getState().accessToken ?? ''}` }
  }
  client.onConnect = () => {
    client.subscribe('/user/queue/messages', (msg) => handlers.onMessage?.(unwrap(msg.body), msg))
    if (conversationId) {
      client.subscribe(`/topic/conversations.${conversationId}`, (msg) => handlers.onTyping?.(unwrap(msg.body), msg))
    }
    handlers.onConnect?.()
  }
  client.onDisconnect = () => handlers.onDisconnect?.()
  // onDisconnect chỉ chạy khi ngắt chủ động; rớt mạng/server đóng socket thì chỉ có onWebSocketClose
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
