import { useQuery } from '@tanstack/react-query'
import { userApi } from '@/api/endpoints'
import { useAuthStore } from '@/store/auth'

// Tên hiển thị của mình. /auth/login chỉ trả username (chính là email) nên họ tên thật
// phải lấy từ hồ sơ; dùng chung query key với trang cá nhân để không tải hai lần.
export function useMyName(): string {
  const username = useAuthStore((s) => s.user?.username)
  const q = useQuery({ queryKey: ['profile', 'me'], queryFn: userApi.me, staleTime: 5 * 60_000 })
  return q.data?.full_name || username?.replace(/@.*$/, '') || 'Bạn'
}
