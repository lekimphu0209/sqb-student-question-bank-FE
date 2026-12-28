// Nhớ trang đang mở khi phiên hết hạn hoặc khi mở liên kết lúc chưa đăng nhập, để đăng nhập xong quay lại.
// Chỉ giữ trong bộ nhớ: tự bấm đăng xuất hoặc đổi sang tài khoản khác thì về trang chủ.
let target: { path: string; userId: number | null } | null = null
let manual = false

export function rememberPath(path: string, userId: number | null) {
  if (!manual && path !== '/') target = { path, userId }
}

export function markManualLogout() {
  manual = true
  target = null
}

export function takePath(userId: number): string {
  const t = target
  target = null
  manual = false
  return t && (t.userId === null || t.userId === userId) ? t.path : '/'
}
