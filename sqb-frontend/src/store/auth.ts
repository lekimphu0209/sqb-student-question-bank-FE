import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { queryClient } from '@/lib/queryClient'

export interface AuthUser {
  user_id: number
  username: string
  role: 'ADMIN' | 'LECTURER' | 'STUDENT'
  avatar_url: string
  cover_url: string
  frame_url: string
  verified: boolean
  profile_completed: boolean
}

interface AuthState {
  accessToken: string | null
  refreshToken: string | null
  user: AuthUser | null
  deviceId: string
  setAuth: (user: AuthUser, accessToken: string, refreshToken: string | null) => void
  setTokens: (accessToken: string, refreshToken: string | null) => void
  logout: () => void
}

function makeDeviceId() {
  return `web-${crypto.randomUUID()}`
}

// Dọn cache theo phiên: TanStack Query + feed cache — tránh lộ data user trước khi đổi tài khoản
function clearSessionCaches() {
  queryClient.clear()
  try {
    localStorage.removeItem('sqb-feed-cache')
  } catch {
    // storage bị chặn -> bỏ qua
  }
}

// Người dùng của phiên gần nhất trong thẻ này, còn nhớ sau khi phiên hết hạn
let lastUser: number | null = null
export const lastUserId = () => lastUser

// Đăng xuất, đổi tài khoản hoặc làm mới token ở thẻ khác: thẻ này phải theo cùng, nếu không vẫn gửi bài, nhắn tin
// dưới tên người cũ. Đổi người thì nạp lại để bỏ hết nội dung đang mở của người trước.
export function syncAuthAcrossTabs() {
  window.addEventListener('storage', async (e) => {
    if (e.key !== 'sqb-auth') return
    const before = useAuthStore.getState().user?.user_id ?? null
    await useAuthStore.persist.rehydrate()
    const after = useAuthStore.getState().user?.user_id ?? null
    if (before === after) return
    queryClient.clear()
    if (before !== null && after !== null) window.location.assign('/')
  })
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      accessToken: null,
      refreshToken: null,
      user: null,
      deviceId: makeDeviceId(),
      setAuth: (user, accessToken, refreshToken) => {
        if (get().user?.user_id !== user.user_id) clearSessionCaches()
        set({ user, accessToken, refreshToken })
      },
      setTokens: (accessToken, refreshToken) => set({ accessToken, refreshToken }),
      logout: () => {
        clearSessionCaches()
        set({ user: null, accessToken: null, refreshToken: null })
      },
    }),
    { name: 'sqb-auth' },
  ),
)

lastUser = useAuthStore.getState().user?.user_id ?? null
useAuthStore.subscribe((s) => {
  if (s.user) lastUser = s.user.user_id
})
