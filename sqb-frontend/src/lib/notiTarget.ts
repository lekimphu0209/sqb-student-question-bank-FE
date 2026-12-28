import { internalPath } from '@/lib/gameInvite'

// Đích của thông báo thường là đường dẫn nội bộ, nhưng cũng có thể là liên kết đầy đủ tới chính trang này
export function openNotiTarget(url: string | null | undefined, navigate: (to: string) => void) {
  if (!url) return
  if (!/^https?:\/\//i.test(url)) return navigate(url.startsWith('/') ? url : `/${url}`)
  const path = internalPath(url)
  if (path) navigate(path)
  else window.open(url, '_blank', 'noopener,noreferrer')
}
