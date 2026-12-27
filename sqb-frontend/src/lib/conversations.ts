import { useInfiniteQuery } from '@tanstack/react-query'
import type { InfiniteData, QueryClient } from '@tanstack/react-query'
import { convApi } from '@/api/endpoints'
import type { ConversationList } from '@/api/types'
import { useAuthStore } from '@/store/auth'

type Pages = InfiniteData<ConversationList, string | number | null>

// Tin cuối đã xem của từng hội thoại. Máy chủ ghi nhận "đã đọc" chậm hơn màn hình,
// nên danh sách tải lại ngay sau khi xem vẫn báo chưa đọc nếu không đối chiếu ở đây.
const readUpTo = new Map<string, number>()
// Kèm mã người dùng: đổi tài khoản trên cùng máy không được lẫn dấu đã xem
const readKey = (conversationId: number) => `${useAuthStore.getState().user?.user_id}:${conversationId}`

function applyRead(data: Pages): Pages {
  return {
    ...data,
    pages: data.pages.map((p) => ({
      ...p,
      items: p.items.map((c) =>
        c.unread_count > 0 && c.last_message && c.last_message.message_id <= (readUpTo.get(readKey(c.conversation_id)) ?? 0)
          ? { ...c, unread_count: 0 }
          : c,
      ),
    })),
  }
}

export function markConversationRead(qc: QueryClient, conversationId: number, lastMessageId: number) {
  const key = readKey(conversationId)
  readUpTo.set(key, Math.max(lastMessageId, readUpTo.get(key) ?? 0))
  qc.setQueryData<Pages>(['conversations'], (d) => d && applyRead(d))
}

// Danh sách hội thoại dùng chung (trang Tin nhắn + khung chat) — cùng query key nên chỉ tải 1 lần
export function useConversations() {
  return useInfiniteQuery({
    queryKey: ['conversations'],
    queryFn: ({ pageParam }) => convApi.list(pageParam, 20),
    initialPageParam: null as string | number | null,
    getNextPageParam: (last) => (last.pagination.has_next ? last.pagination.after : undefined),
    select: applyRead,
  })
}
