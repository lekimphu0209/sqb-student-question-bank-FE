import { useState } from 'react'
import { NavLink, Link, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useAuthStore } from '@/store/auth'
import { authApi, gameApi } from '@/api/endpoints'
import { getTheme, toggleTheme } from '@/lib/theme'
import { Avatar, Logo } from './ui'
import {
  Home, Search, Users, MessageCircle, Clapperboard, PenLine, BookOpen, Gamepad2,
  CheckSquare, FileText, Ban, Bell, Smartphone, Sun, Moon, Menu, X, CheckCircle2, LogOut,
  ShoppingBag, ChevronDown, ChevronUp, ShieldCheck, GraduationCap, LayoutGrid, Settings,
} from 'lucide-react'
import HeaderSearch from './HeaderSearch'
import ChatDock from './ChatDock'
import NotiBell from './NotiBell'
import OfflineBanner from './OfflineBanner'

// 5 tab icon giữa navbar (kiểu FB)
const NAV_TABS = [
  { to: '/', label: 'Trang chủ', Icon: Home },
  { to: '/friends', label: 'Bạn bè', Icon: Users },
  { to: '/questions/my-submissions', label: 'Ngân hàng đề', Icon: BookOpen },
  { to: '/games', label: 'Minigame', Icon: Gamepad2 },
  { to: '/shop', label: 'Cửa hàng', Icon: ShoppingBag },
]

// Sidebar kiểu FB: 5 mục chính luôn hiện — phần còn lại nằm sau nút "Xem thêm"
const NAV_MAIN = [
  { to: '/', label: 'Trang chủ', Icon: Home },
  { to: '/search', label: 'Tìm kiếm', Icon: Search },
  { to: '/friends', label: 'Bạn bè', Icon: Users },
  { to: '/messages', label: 'Tin nhắn', Icon: MessageCircle },
  { to: '/videos', label: 'Video bài giảng', Icon: Clapperboard },
]
const NAV_TOOLS = [
  { to: '/questions/propose', label: 'Đề xuất câu hỏi', Icon: PenLine },
  { to: '/questions/my-submissions', label: 'Phiên của tôi', Icon: BookOpen },
  { to: '/games', label: 'Minigame & BXH', Icon: Gamepad2 },
  { to: '/shop', label: 'Cửa hàng', Icon: ShoppingBag },
]
const NAV_LECTURER = [
  { to: '/lecturer/review', label: 'Duyệt câu hỏi', Icon: CheckSquare },
  { to: '/lecturer/classes', label: 'Lớp học phần', Icon: GraduationCap },
  { to: '/lecturer/exams', label: 'Đề thi', Icon: FileText },
]
const NAV_SETTINGS = [
  { to: '/settings/security', label: 'Bảo mật', Icon: ShieldCheck },
  { to: '/settings/blocked', label: 'Đã chặn', Icon: Ban },
  { to: '/settings/push', label: 'Thông báo đẩy', Icon: Bell },
  { to: '/settings/devices', label: 'Thiết bị', Icon: Smartphone },
]
// Mục chính trên thanh nav mobile (phần còn lại nằm trong drawer "Menu")
const NAV_MOBILE = [
  { to: '/', label: 'Trang chủ', Icon: Home },
  { to: '/search', label: 'Tìm kiếm', Icon: Search },
  { to: '/friends', label: 'Bạn bè', Icon: Users },
  { to: '/messages', label: 'Tin nhắn', Icon: MessageCircle },
]

function LeaderboardWidget() {
  const q = useQuery({ queryKey: ['leaderboard', 'SEMESTER'], queryFn: () => gameApi.leaderboard('SEMESTER', undefined, null, 5) })
  if (q.isPending) return <div className="card text-sm text-textMuted">Đang tải BXH...</div>
  if (q.isError || !q.data) return null
  return (
    <div className="card space-y-2">
      <div className="flex items-center justify-between">
        <h3 className="font-semibold text-sm">Bảng xếp hạng</h3>
        <Link to="/games" className="text-xs text-primary hover:underline">Xem tất cả</Link>
      </div>
      {q.data.entries.slice(0, 5).map((e) => (
        <Link
          to={`/users/${e.user_id}`}
          key={e.user_id}
          className={`flex items-center gap-2 rounded-md px-2 py-1.5 hover:bg-hoverBg ${e.is_current_user ? 'bg-primary/10' : ''}`}
        >
          <span className="w-5 text-center text-xs font-bold text-textMuted">{e.rank}</span>
          <Avatar src={e.avatar_url} name={e.full_name} size={28} />
          <span className="flex-1 truncate text-sm">{e.full_name}</span>
          <span className="text-xs font-semibold text-primary">{e.total_points}</span>
        </Link>
      ))}
    </div>
  )
}

function CheckInWidget() {
  const qc = useQueryClient()
  const q = useQuery({ queryKey: ['checkin'], queryFn: gameApi.checkInStatus })
  const checkIn = useMutation({
    mutationFn: gameApi.checkIn,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['checkin'] }),
  })
  if (q.isPending || q.isError || !q.data) return null
  return (
    <div className="card space-y-2 text-sm">
      <div className="flex items-center justify-between">
        <h3 className="font-semibold">Điểm danh</h3>
        <span className="text-xs text-textMuted">Chuỗi {q.data.current_streak} ngày</span>
      </div>
      {q.data.has_checked_in_today ? (
        <p className="text-success text-sm flex items-center gap-1">
          <CheckCircle2 size={16} /> Đã điểm danh hôm nay
        </p>
      ) : (
        <button className="btn-primary w-full" onClick={() => checkIn.mutate()} disabled={checkIn.isPending}>
          {checkIn.isPending ? 'Đang điểm danh...' : 'Điểm danh nhận xu'}
        </button>
      )}
      {checkIn.isSuccess && <p className="text-xs text-success">+{checkIn.data.coin_earned} xu</p>}
    </div>
  )
}

export default function Layout() {
  const { user, refreshToken, deviceId, logout } = useAuthStore()
  const navigate = useNavigate()
  const [menuOpen, setMenuOpen] = useState(false)
  const [menuDd, setMenuDd] = useState(false)
  const [avatarDd, setAvatarDd] = useState(false)
  const [expanded, setExpanded] = useState(false)
  const [dark, setDark] = useState(getTheme() === 'dark')

  const isLecturer = user?.role === 'LECTURER' || user?.role === 'ADMIN'
  const navItems = [...NAV_MAIN, ...NAV_TOOLS, ...(isLecturer ? NAV_LECTURER : []), ...NAV_SETTINGS]
  const location = useLocation()
  // Trang tin nhắn, bạn bè, hồ sơ cần bố cục riêng full-width, không ép grid/sidebar feed
  const isMessages =
    location.pathname.startsWith('/messages') ||
    location.pathname.startsWith('/friends') ||
    location.pathname === '/me' ||
    location.pathname.startsWith('/users/')

  async function onLogout() {
    try {
      await authApi.logout(refreshToken, deviceId)
    } catch {
      // vẫn đăng xuất phía client
    }
    logout()
    navigate('/login')
  }

  return (
    <div className="min-h-screen">
      {/* Header 56px cố định — trái: logo tròn + search, giữa: 5 tab icon, phải: nút tròn */}
      <header className="sticky top-0 z-20 bg-surface shadow-[0_1px_4px_rgba(0,0,0,0.1)]">
        <div className="mx-auto max-w-[1800px] px-4 h-14 flex items-center">
          {/* Trái: logo tròn + ô tìm kiếm pill */}
          <div className="flex items-center gap-2 shrink-0">
            <NavLink to="/" aria-label="SQB — Trang chủ" className="shrink-0">
              <Logo size={40} />
            </NavLink>
            <HeaderSearch />
          </div>

          {/* Giữa: 5 tab icon (desktop) */}
          <nav className="hidden lg:flex flex-1 justify-center gap-1 self-stretch">
            {NAV_TABS.map((n) => (
              <NavLink
                key={n.to}
                to={n.to}
                end={n.to === '/'}
                title={n.label}
                className={({ isActive }) =>
                  `relative w-24 xl:w-28 flex items-center justify-center ${
                    isActive ? 'text-primary' : 'text-textMuted rounded-lg my-1 hover:bg-hoverBg'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    <n.Icon size={26} />
                    {isActive && <span className="absolute bottom-0 left-0 right-0 h-[3px] bg-primary rounded-t" />}
                  </>
                )}
              </NavLink>
            ))}
          </nav>

          {/* Phải: nút tròn Menu, Messenger, Thông báo, Avatar */}
          <div className="ml-auto lg:ml-0 flex items-center gap-2">
            <div className="relative">
              <button
                className="nav-btn"
                aria-label="Menu"
                onClick={() => {
                  setMenuDd((v) => !v)
                  setAvatarDd(false)
                }}
              >
                <LayoutGrid size={20} />
              </button>
              {menuDd && (
                <>
                  <div className="fixed inset-0 z-30" onClick={() => setMenuDd(false)} />
                  <div className="dropdown absolute right-0 top-full mt-2 z-40 w-[320px] p-3">
                    <div className="font-bold text-lg px-1 pb-2">Menu</div>
                    <div className="grid grid-cols-2 gap-1">
                      {[...NAV_TOOLS, ...(isLecturer ? NAV_LECTURER : [])].map((n) => (
                        <NavLink
                          key={n.to}
                          to={n.to}
                          onClick={() => setMenuDd(false)}
                          className="dropdown-item"
                        >
                          <span className="w-9 h-9 rounded-full bg-secondaryBtn flex items-center justify-center shrink-0">
                            <n.Icon size={18} />
                          </span>
                          {n.label}
                        </NavLink>
                      ))}
                    </div>
                    <div className="border-t border-border mt-2 pt-2">
                      <div className="px-3 pb-1 text-xs font-semibold text-textMuted flex items-center gap-1">
                        <Settings size={13} /> Cài đặt & Riêng tư
                      </div>
                      {NAV_SETTINGS.map((n) => (
                        <NavLink
                          key={n.to}
                          to={n.to}
                          onClick={() => setMenuDd(false)}
                          className="dropdown-item"
                        >
                          <n.Icon size={18} className="text-textMuted" />
                          {n.label}
                        </NavLink>
                      ))}
                    </div>
                  </div>
                </>
              )}
            </div>
            <Link to="/messages" className="nav-btn" aria-label="Messenger">
              <MessageCircle size={20} />
            </Link>
            <NotiBell />
            <div className="relative">
              <button
                className="w-10 h-10 rounded-full overflow-hidden ring-2 ring-transparent hover:ring-border transition"
                aria-label="Tài khoản"
                onClick={() => {
                  setAvatarDd((v) => !v)
                  setMenuDd(false)
                }}
              >
                <Avatar src={user?.avatar_url} name={user?.username ?? '?'} size={40} />
              </button>
              {avatarDd && (
                <>
                  <div className="fixed inset-0 z-30" onClick={() => setAvatarDd(false)} />
                  <div className="dropdown absolute right-0 top-full mt-2 z-40 w-72 p-2">
                    <NavLink
                      to="/me"
                      onClick={() => setAvatarDd(false)}
                      className="dropdown-item !py-2.5"
                    >
                      <Avatar src={user?.avatar_url} name={user?.username ?? '?'} size={38} />
                      <div className="leading-tight">
                        <div className="font-semibold">{user?.username ?? 'Trang cá nhân'}</div>
                        <div className="text-xs text-textMuted">Xem trang cá nhân của bạn</div>
                      </div>
                    </NavLink>
                    <div className="border-t border-border my-1" />
                    <button
                      className="dropdown-item w-full"
                      onClick={() => setDark(toggleTheme() === 'dark')}
                    >
                      <span className="w-9 h-9 rounded-full bg-secondaryBtn flex items-center justify-center shrink-0">
                        {dark ? <Sun size={18} /> : <Moon size={18} />}
                      </span>
                      {dark ? 'Chế độ sáng' : 'Chế độ tối'}
                    </button>
                    <NavLink to="/settings/security" onClick={() => setAvatarDd(false)} className="dropdown-item">
                      <span className="w-9 h-9 rounded-full bg-secondaryBtn flex items-center justify-center shrink-0">
                        <ShieldCheck size={18} />
                      </span>
                      Bảo mật & Tài khoản
                    </NavLink>
                    <div className="border-t border-border my-1" />
                    <button
                      className="dropdown-item w-full"
                      onClick={() => {
                        setAvatarDd(false)
                        onLogout()
                      }}
                    >
                      <span className="w-9 h-9 rounded-full bg-secondaryBtn flex items-center justify-center shrink-0">
                        <LogOut size={18} />
                      </span>
                      Đăng xuất
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Banner cảnh báo mất mạng/backend chết — hiện dưới header khi phát hiện lỗi mạng liên tiếp */}
      <OfflineBanner />

      {isMessages ? (
        /* Messenger: trang tự quản lý layout 3 cột full-width */
        <main className="min-w-0">
          <div key={location.pathname} className="animate-fade-in min-h-[60vh]">
            <Outlet />
          </div>
        </main>
      ) : (
      /* Layout 3 cột kiểu Facebook */
      <div className="mx-auto max-w-[1400px] 2xl:max-w-[1600px] px-4 grid grid-cols-1 lg:grid-cols-[280px_1fr] xl:grid-cols-[300px_1fr_300px] 2xl:grid-cols-[360px_1fr_360px] gap-4">
        {/* Sidebar trái */}
        <aside className="hidden lg:block">
          {/* Sidebar full-height tự scroll như FB (header 56px) */}
          <nav className="sticky top-14 h-[calc(100vh-56px)] overflow-y-auto fb-scroll py-3 space-y-0.5">
            <NavLink
              to="/me"
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-lg px-2 py-2 text-[15px] font-semibold ${
                  isActive ? 'bg-primary/10 text-primary' : 'text-text hover:bg-hoverBg'
                }`
              }
            >
              <Avatar src={user?.avatar_url} name={user?.username ?? '?'} size={36} />
              {user?.username ?? 'Trang cá nhân'}
            </NavLink>
            {NAV_MAIN.map((n) => (
              <NavLink
                key={n.to}
                to={n.to}
                end={n.to === '/'}
                className={({ isActive }) =>
                  `flex items-center gap-3 rounded-lg px-2 py-2 text-[15px] font-medium ${
                    isActive ? 'bg-primary/10 text-primary' : 'text-text hover:bg-hoverBg'
                  }`
                }
              >
                <span className="w-9 h-9 rounded-full bg-border/40 flex items-center justify-center shrink-0">
                  <n.Icon size={18} />
                </span>
                {n.label}
              </NavLink>
            ))}

            {/* Mục mở rộng — gom sau nút Xem thêm giống sidebar FB */}
            {expanded && (
              <>
                {[...NAV_TOOLS, ...(isLecturer ? NAV_LECTURER : [])].map((n) => (
                  <NavLink
                    key={n.to}
                    to={n.to}
                    className={({ isActive }) =>
                      `flex items-center gap-3 rounded-lg px-2 py-2 text-[15px] font-medium ${
                        isActive ? 'bg-primary/10 text-primary' : 'text-text hover:bg-hoverBg'
                      }`
                    }
                  >
                    <span className="w-9 h-9 rounded-full bg-border/40 flex items-center justify-center shrink-0">
                      <n.Icon size={18} />
                    </span>
                    {n.label}
                  </NavLink>
                ))}
                <div className="px-2 pt-2 pb-1 text-xs font-semibold text-textMuted">Cài đặt & Riêng tư</div>
                {NAV_SETTINGS.map((n) => (
                  <NavLink
                    key={n.to}
                    to={n.to}
                    className={({ isActive }) =>
                      `flex items-center gap-3 rounded-lg px-2 py-2 text-[15px] font-medium ${
                        isActive ? 'bg-primary/10 text-primary' : 'text-text hover:bg-hoverBg'
                      }`
                    }
                  >
                    <span className="w-9 h-9 rounded-full bg-border/40 flex items-center justify-center shrink-0">
                      <n.Icon size={18} />
                    </span>
                    {n.label}
                  </NavLink>
                ))}
              </>
            )}
            <button
              className="flex items-center gap-3 rounded-lg px-2 py-2 text-[15px] font-medium text-text hover:bg-hoverBg w-full"
              onClick={() => setExpanded((v) => !v)}
            >
              <span className="w-9 h-9 rounded-full bg-border/40 flex items-center justify-center shrink-0">
                {expanded ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
              </span>
              {expanded ? 'Ẩn bớt' : 'Xem thêm'}
            </button>
          </nav>
        </aside>

        {/* Nội dung chính — feed 680px chuẩn FB */}
        <main className="mx-auto w-full max-w-[680px] space-y-4 min-w-0 pt-4">
          <div key={location.pathname} className="animate-fade-in space-y-4">
            <Outlet />
          </div>
        </main>

        {/* Cột phải */}
        <aside className="hidden xl:block">
          <div className="sticky top-14 h-[calc(100vh-56px)] overflow-y-auto fb-scroll py-4 space-y-4">
            <CheckInWidget />
            <LeaderboardWidget />
          </div>
        </aside>
      </div>
      )}

      {/* Bottom nav mobile (<lg) */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-20 bg-surface border-t border-border flex">
        {NAV_MOBILE.map((n) => (
          <NavLink
            key={n.to}
            to={n.to}
            end={n.to === '/'}
            className={({ isActive }) =>
              `flex-1 flex flex-col items-center py-1.5 text-[10px] ${isActive ? 'text-primary' : 'text-textMuted'}`
            }
          >
            <n.Icon size={20} />
            {n.label}
          </NavLink>
        ))}
        <button
          className="flex-1 flex flex-col items-center py-1.5 text-[10px] text-textMuted"
          onClick={() => setMenuOpen(true)}
        >
          <Menu size={20} />
          Menu
        </button>
      </nav>

      {/* Cửa sổ chat nổi góc phải dưới (Messenger) */}
      <ChatDock />

      {/* Drawer menu mobile chứa các mục còn lại */}
      {menuOpen && (
        <div className="lg:hidden fixed inset-0 z-30">
          <div className="absolute inset-0 bg-black/40" onClick={() => setMenuOpen(false)} />
          <div className="absolute right-0 top-0 bottom-0 w-72 bg-surface p-4 overflow-y-auto">
            <div className="flex items-center justify-between mb-3">
              <span className="font-bold">Menu</span>
              <button className="btn-ghost px-2" onClick={() => setMenuOpen(false)} aria-label="Đóng menu">
                <X size={18} />
              </button>
            </div>
            <nav className="space-y-1" onClick={() => setMenuOpen(false)}>
              {navItems.map((n) => (
                <NavLink
                  key={n.to}
                  to={n.to}
                  end={n.to === '/'}
                  className={({ isActive }) =>
                    `flex items-center gap-3 rounded-lg px-2 py-2 text-[15px] font-medium ${
                      isActive ? 'bg-primary/10 text-primary' : 'text-text hover:bg-hoverBg'
                    }`
                  }
                >
                  <n.Icon size={18} className="shrink-0" />
                  {n.label}
                </NavLink>
              ))}
            </nav>
          </div>
        </div>
      )}
    </div>
  )
}

