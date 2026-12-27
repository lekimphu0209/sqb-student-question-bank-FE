import { useQuery } from '@tanstack/react-query'
import { convApi } from '@/api/endpoints'
import type { Conversation } from '@/api/types'

// Hội thoại trực tiếp có người kia đang hoạt động. Lỗi thì coi như không biết, không làm phiền người dùng.
export function usePresence(convs: Conversation[]): Set<number> {
  const ids = convs.filter((c) => c.type === 'DIRECT').map((c) => c.conversation_id).slice(0, 100)
  const q = useQuery({
    queryKey: ['presence', ids.join(',')],
    queryFn: () => convApi.presence(ids),
    enabled: ids.length > 0,
    refetchInterval: 45_000,
    retry: false,
  })
  return new Set((q.data ?? []).filter((p) => p.active).map((p) => p.conversation_id))
}
