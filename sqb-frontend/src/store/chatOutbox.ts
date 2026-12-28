import { create } from 'zustand'
import type { ChatMessage, ReplyPreview } from '@/api/types'

// Hàng đợi tin đi. STOMP publish không có phản hồi thành công/thất bại, nên tin chỉ được coi là
// "đã gửi" khi server phát lại nó (hoặc nó xuất hiện trong lịch sử). Đặt ngoài component để tin
// chưa gửi không mất khi người dùng chuyển hội thoại hay thu nhỏ khung chat.
export type OutboxStatus = 'queued' | 'sending' | 'failed'

export interface OutboxItem {
  localId: string
  userId: number
  conversationId: number
  content: string
  type: 'TEXT' | 'IMAGE' | 'VIDEO' | 'GIF'
  mediaUrls: string[]
  replyTo: ReplyPreview | null
  createdAt: string
  // message_id lớn nhất đã biết lúc gửi — tin server trả về phải mới hơn mốc này mới là tin của mình
  afterId: number
  status: OutboxStatus
  sentAt: number
}

interface OutboxState {
  items: OutboxItem[]
  // message_id đã khớp với 1 tin trong hàng đợi — tránh 2 tin trùng nội dung cùng khớp 1 id
  matched: number[]
  add: (item: OutboxItem) => void
  patch: (localId: string, p: Partial<OutboxItem>) => void
  remove: (localId: string) => void
  reconcile: (conversationId: number, userId: number, messages: ChatMessage[]) => void
}

export const useChatOutbox = create<OutboxState>((set) => ({
  items: [],
  matched: [],
  add: (item) => set((s) => ({ items: [...s.items, item] })),
  patch: (localId, p) =>
    set((s) => ({ items: s.items.map((x) => (x.localId === localId ? { ...x, ...p } : x)) })),
  remove: (localId) => set((s) => ({ items: s.items.filter((x) => x.localId !== localId) })),
  reconcile: (conversationId, userId, messages) =>
    set((s) => {
      const used = new Set(s.matched)
      const items = s.items.filter((it) => {
        if (it.conversationId !== conversationId || it.userId !== userId || it.status === 'queued') return true
        const hit = messages.find(
          (m) =>
            m.sender_id === userId &&
            m.message_id > it.afterId &&
            !used.has(m.message_id) &&
            (m.content ?? '').trim() === it.content &&
            (m.media_urls?.length ?? 0) === it.mediaUrls.length,
        )
        if (hit) used.add(hit.message_id)
        return !hit
      })
      return items.length === s.items.length ? s : { items, matched: [...used] }
    }),
}))
