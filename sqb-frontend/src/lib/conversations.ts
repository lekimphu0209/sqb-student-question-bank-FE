import { useInfiniteQuery } from '@tanstack/react-query'
import { convApi } from '@/api/endpoints'

// Danh sách hội thoại dùng chung (trang Tin nhắn + khung chat) — cùng query key nên chỉ tải 1 lần
export function useConversations() {
  return useInfiniteQuery({
    queryKey: ['conversations'],
    queryFn: ({ pageParam }) => convApi.list(pageParam, 20),
    initialPageParam: null as string | number | null,
    getNextPageParam: (last) => (last.pagination.has_next ? last.pagination.after : undefined),
  })
}
