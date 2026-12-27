import { ApiError } from '@/api/client'
import { convApi } from '@/api/endpoints'
import type { ConversationList } from '@/api/types'

// Chặn vòng lặp vô hạn nếu backend trả cursor sai: 20 trang x 50 = 1000 hội thoại
const MAX_PAGES = 20

// members của backend là mảng trần theo OpenAPI, nhưng FE từng gặp dạng { items } — nhận cả hai
async function hasMember(conversationId: number, userId: number): Promise<boolean> {
  try {
    const res: unknown = await convApi.members(conversationId)
    const list = (Array.isArray(res) ? res : (res as { items?: unknown[] } | null)?.items) ?? []
    return (list as { user_id: number | string }[]).some((m) => Number(m.user_id) === userId)
  } catch {
    return false
  }
}

async function findExistingDirect(userId: number): Promise<number | null> {
  let after: string | number | null = null
  for (let page = 0; page < MAX_PAGES; page++) {
    const list: ConversationList = await convApi.list(after, 50)
    const directs = (list.items ?? []).filter((c) => c.type === 'DIRECT')
    const checks = await Promise.all(directs.map((c) => hasMember(c.conversation_id, userId)))
    const found = directs[checks.indexOf(true)]
    if (found) return found.conversation_id

    const next = list.pagination?.has_next ? list.pagination.after : null
    if (next == null || next === after) return null
    after = next
  }
  return null
}

// Mở chat 1-1 với một user: tạo mới, hoặc lấy lại hội thoại đã có.
// Backend bug (probe live 2026-12-27): POST /conversations/direct trả 500 khi hội thoại ĐÃ tồn tại,
// trái với OpenAPI ("trả về bản ghi hiện có"). Người thứ hai bấm "Nhắn tin" luôn dính lỗi này.
// Mọi nút "Nhắn tin" phải đi qua hàm này, không gọi thẳng convApi.createDirect.
export async function openDirectChat(userId: number): Promise<number> {
  try {
    const conv = await convApi.createDirect(userId)
    return conv.conversation_id
  } catch (err) {
    // 4xx là từ chối có chủ đích (bị chặn, tự nhắn cho mình...) — giữ nguyên thông báo gốc
    const status = err instanceof ApiError ? err.status : undefined
    if (status !== undefined && status >= 400 && status < 500) throw err

    const existing = await findExistingDirect(userId).catch(() => null)
    if (existing === null) throw err
    return existing
  }
}
