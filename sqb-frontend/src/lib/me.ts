import { useEffect } from 'react'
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

// Khung ảnh đại diện có thể được đổi ở máy khác: lấy theo hồ sơ mới nhất cho thanh trên cùng
export function useSyncMyFrame() {
  const q = useQuery({ queryKey: ['profile', 'me'], queryFn: userApi.me, staleTime: 5 * 60_000 })
  const profile = q.data
  useEffect(() => {
    const user = useAuthStore.getState().user
    if (!profile || !user || user.user_id !== profile.user_id) return
    const frame_url = profile.frame_url ?? ''
    if (frame_url !== (user.frame_url ?? '')) useAuthStore.setState({ user: { ...user, frame_url } })
  }, [profile])
}
