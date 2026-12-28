// Backend chưa có API tạo minigame, nên "tổ chức" = đăng bài công khai mời sinh viên vào trò có sẵn.
export const INVITE_PREFIX = '🎮 MINIGAME'
const PUBLIC_ORIGIN = 'https://sqb-frontend-ten.vercel.app'

// Đăng từ máy cá nhân thì liên kết vẫn phải trỏ tới trang chính thức
export function publicOrigin(): string {
  return /^(localhost|127\.|\[::1\])/.test(location.hostname) ? PUBLIC_ORIGIN : location.origin
}

// Gộp dấu / ở đầu: "//trang-khac.com" sẽ bị router hiểu là địa chỉ của trang khác.
// Liên kết nội bộ -> trả về đường dẫn để điều hướng trong app; liên kết ngoài -> null
export function internalPath(url: string): string | null {
  try {
    const u = new URL(url)
    return u.origin === location.origin || u.origin === PUBLIC_ORIGIN ? u.pathname.replace(/^[\\/]+/, '/') + u.search + u.hash : null
  } catch {
    return null
  }
}
