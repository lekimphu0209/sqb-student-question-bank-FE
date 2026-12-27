import type { ChatMessage } from '@/api/types'

export type WsEvent = 'message' | 'revoked' | 'read' | 'typing' | 'group'

// Mọi sự kiện đến chung /user/queue/messages. Nhận dạng theo tên sự kiện, thiếu tên thì theo trường có mặt:
// biên nhận đã đọc và thu hồi cũng có message_id nên không được coi là tin mới.
export function wsEvent(payload: unknown): WsEvent {
  const p = (payload ?? {}) as Record<string, any>
  const name = String(p.type ?? p.event_type ?? p.event ?? '').toUpperCase()
  if (name.startsWith('GROUP_')) return 'group'
  if (name.includes('TYPING') || p.typing !== undefined || p.is_typing !== undefined) return 'typing'
  if (name.includes('REVOKED') || p.revoked === true) return 'revoked'
  if (name.includes('READ')) return 'read'
  return p.content !== undefined || p.media_urls !== undefined || p.sender !== undefined ? 'message' : 'read'
}

export function normalizeWsMessage(payload: unknown): ChatMessage | null {
  const p = payload as Record<string, any>
  if (!p) return null
  // WsMessageBroadcastDto có thể snake_case hoặc camelCase.
  // Verified live qua probe WS thật 2026-12: sender lồng trong object
  // sender:{user_id, full_name, avatar_url, frame_url} — KHÔNG phải flat sender_id/sender_name.
  const sender = (p.sender && typeof p.sender === 'object' ? p.sender : {}) as Record<string, any>
  const id = Number(p.message_id ?? p.messageId)
  if (!id || Number.isNaN(id)) return null
  return {
    message_id: id,
    sender_id: Number(p.sender_id ?? p.senderId ?? sender.user_id ?? sender.userId ?? 0),
    sender_name: String(p.sender_name ?? p.senderName ?? sender.full_name ?? sender.fullName ?? ''),
    avatar_url: String(p.avatar_url ?? p.avatarUrl ?? sender.avatar_url ?? sender.avatarUrl ?? ''),
    frame_url: String(p.frame_url ?? p.frameUrl ?? sender.frame_url ?? sender.frameUrl ?? ''),
    content: String(p.content ?? ''),
    message_type: (p.message_type ?? p.messageType ?? 'TEXT') as ChatMessage['message_type'],
    media_urls: (p.media_urls ?? p.mediaUrls ?? []) as ChatMessage['media_urls'],
    reply_to_message: (() => {
      const r = p.reply_to_message ?? p.replyToMessage
      return r && typeof r === 'object'
        ? {
            message_id: Number(r.message_id ?? r.messageId ?? 0),
            sender_id: Number(r.sender_id ?? r.senderId ?? 0),
            sender_name: String(r.sender_name ?? r.senderName ?? ''),
            content_preview: String(r.content_preview ?? r.contentPreview ?? ''),
          }
        : null
    })(),
    created_at: String(p.created_at ?? p.createdAt ?? new Date().toISOString()),
    edited: Boolean(p.edited),
    revoked: Boolean(p.revoked),
  }
}

// Hội thoại mà payload realtime thuộc về — null khi backend không gửi kèm
export function wsConversationId(payload: unknown): number | null {
  const p = payload as Record<string, any> | null
  const id = Number(p?.conversation_id ?? p?.conversationId ?? p?.conversation?.conversation_id ?? p?.conversation?.id)
  return id || null
}
