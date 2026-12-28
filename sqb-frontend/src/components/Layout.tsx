import { markManualLogout } from '@/lib/returnTo'
import { usePageTitle } from '@/lib/pageTitle'
import { toast } from '@/lib/toast'
import { useEffect, useState } from 'react'
import { NavLink, Link, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  Award, Ban, Bell, BookOpen, CalendarDays, CheckCircle2, CheckSquare, ChevronDown, ChevronUp, Clapperboard, FileText, Flag, GraduationCap, Home,
  LayoutGrid, LogOut, Medal, Menu, MessageCircle, Moon, PenLine, Search, Settings, ShieldCheck, ShoppingBag, Smartphone, Sun,
  Target, Trophy, UserCog, Users, X, type LucideIcon,
} from 'lucide-react'
import { useAuthStore } from '@/store/auth'
import { authApi, friendApi, gameApi } from '@/api/endpoints'
import { getTheme, toggleTheme } from '@/lib/theme'
import { useMyName, useSyncMyFrame } from '@/lib/me'
import { Avatar, Logo } from './ui'
import HeaderSearch from './HeaderSearch'
import ChatDock from './ChatDock'
import NotiBell from './NotiBell'
import OfflineBanner from './OfflineBanner'

interface NavItem {
  to: string
  label: string
  Icon: LucideIcon
}

// 5 tab icon giữa header
const NAV_TABS: NavItem[] = [
  { to: '/', label: 'Trang chủ', Icon: Home },
  { to: '/friends', label: 'Bạn bè', Icon: Users },
  { to: '/videos', label: 'Video bài giảng', Icon: Clapperboard },
  { to: '/practice', label: 'Luyện tập', Icon: Target },
  { to: '/games', label: 'Minigame & xếp hạng', Icon: Trophy },
]
// Sidebar trái: các mục chính luôn hiện, phần còn lại nằm sau nút "Xem thêm"
const NAV_MAIN: NavItem[] = [
  { to: '/friends', label: 'Bạn bè', Icon: Users },
  { to: '/messages', label: 'Đoạn chat', Icon: MessageCircle },
  { to: '/practice', label: 'Luyện tập', Icon: Target },
  { to: '/questions/propose', label: 'Đề xuất câu hỏi', Icon: PenLine },
  { to: '/questions/my-submissions', label: 'Phiên của tôi', Icon: BookOpen },
  { to: '/videos', label: 'Video bài giảng', Icon: Clapperboard },
  { to: '/games', label: 'Minigame & xếp hạng', Icon: Trophy },
  { to: '/shop', label: 'Cửa hàng', Icon: ShoppingBag },
]
const NAV_TOOLS = NAV_MAIN.slice(2)
const NAV_LECTURER: NavItem[] = [
  { to: '/lecturer/review', label: 'Duyệt câu hỏi', Icon: CheckSquare },
  { to: '/lecturer/rewards', label: 'Thưởng điểm', Icon: Award },
  { to: '/lecturer/classes', label: 'Lớp học phần', Icon: GraduationCap },
  { to: '/lecturer/exams', label: 'Đề thi', Icon: FileText },
]
const NAV_ADMIN: NavItem[] = [
  { to: '/admin/accounts', label: 'Tài khoản', Icon: UserCog },
  { to: '/admin/semesters', label: 'Học kỳ', Icon: CalendarDays },
  { to: '/admin/classes', label: 'Môn học và lớp', Icon: GraduationCap },
  { to: '/admin/badges', label: 'Huy hiệu', Icon: Medal },
  { to: '/admin/reports', label: 'Báo cáo vi phạm', Icon: Flag },
]
const NAV_SETTINGS: NavItem[] = [
  { to: '/settings/security', label: 'Bảo mật', Icon: ShieldCheck },
  { to: '/settings/blocked', label: 'Đã chặn', Icon: Ban },
  { to: '/settings/push', label: 'Thông báo đẩy', Icon: Bell },
  { to: '/settings/devices', label: 'Thiết bị', Icon: Smartphone },
]
const NAV_MOBILE: NavItem[] = [
  { to: '/', label: 'Trang chủ', Icon: Home },
  { to: '/search', label: 'Tìm kiếm', Icon: Search },
  { to: '/friends', label: 'Bạn bè', Icon: Users },
  { to: '/messages', label: 'Đoạn chat', Icon: MessageCircle },
]

function SideLink({ item }: { item: NavItem }) {
  return (
    <NavLink
      to={item.to}
      end={item.to === '/'}
      className={({ isActive }) =>
        `flex items-center gap-3 rounded-lg px-2 h-[52px] text-[15px] font-medium transition-colors ${isActive ? 'bg-hoverBg lg:bg-secondaryBtn/70' : 'hover:bg-secondaryBtn/70'}`
      }
    >
      <span className="w-9 h-9 rounded-full bg-primary/10 text-primary flex items-center justify-center shrink-0">
        <item.Icon size={20} />
      </span>
      <span className="truncate">{item.label}</span>
    </NavLink>
  )
}

function LeaderboardWidget() {
  const q = useQuery({ queryKey: ['leaderboard', 'widget'], queryFn: () => gameApi.leaderboard('SEMESTER', undefined, null, 5) })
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
          <Avatar src={e.avatar_url} frame={e.frame_url} name={e.full_name} size={28} />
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
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['checkin'] })
      qc.invalidateQueries({ queryKey: ['shop'] })
    },
    onError: (e: Error) => {
      toast(e.message, 'error')
      qc.invalidateQueries({ queryKey: ['checkin'] })
    },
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

// Danh sách "Người liên hệ" cột phải — bấm để mở đoạn chat
function ContactsWidget() {
  const q = useQuery({ queryKey: ['friends'], queryFn: () => friendApi.list(null, 50) })
  const list = q.data?.items ?? []
  if (list.length === 0) return null
  return (
    <section className="border-t border-border pt-3" aria-label="Người liên hệ">
      <h3 className="px-2 pb-1 text-[17px] font-semibold text-textMuted">Người liên hệ</h3>
      {list.map((f) => (
        <Link key={f.user_id} to={`/messages/new?to=${f.user_id}`} className="flex items-center gap-3 rounded-lg px-2 h-[52px] hover:bg-secondaryBtn/70">
          <Avatar src={f.avatar_url} frame={f.frame_url} name={f.full_name} size={36} />
          <span className="truncate text-[15px] font-medium">{f.full_name}</span>
        </Link>
      ))}
    </section>
  )
}

export default function Layout() {
  const { user, refreshToken, deviceId, logout } = useAuthStore()
  const navigate = useNavigate()
  const location = useLocation()
  const myName = useMyName()
  useSyncMyFrame()
  usePageTitle(location.pathname)
  const [menuOpen, setMenuOpen] = useState(false)
  const [menuDd, setMenuDd] = useState(false)
  const [avatarDd, setAvatarDd] = useState(false)
  const [expanded, setExpanded] = useState(false)
  const [dark, setDark] = useState(getTheme() === 'dark')

  const isLecturer = user?.role === 'LECTURER' || user?.role === 'ADMIN'
  const isAdmin = user?.role === 'ADMIN'
  const path = location.pathname
  const inMessages = path.startsWith('/messages')
  // Đang mở 1 hội thoại: ẩn thanh nav dưới trên mobile để không che ô nhập tin
  const inThread = path.startsWith('/messages/')
  // Tin nhắn, bạn bè, hồ sơ tự quản lý bố cục toàn chiều ngang
  const fullBleed = inMessages || path.startsWith('/friends') || path === '/me' || path.startsWith('/users/')
  // Trang dạng lưới/bảng cần rộng hơn cột feed
  const wide = /^\/(games|shop|lecturer|admin|practice|questions)/.test(path)

  // Đổi trang thì về đầu trang và đóng menu
  useEffect(() => {
    setMenuOpen(false)
    if (!inMessages) window.scrollTo(0, 0)
  }, [path, inMessages])

  async function onLogout() {
    try {
      await authApi.logout(refreshToken, deviceId)
    } catch {
      // vẫn đăng xuất phía client
    }
    markManualLogout()
    logout()
    navigate('/login')
  }

  return (
    <div className="min-h-screen">
      {/* Header 56px cố định — trái: logo tròn + search, giữa: 5 tab icon, phải: nút tròn */}
      <header className="sticky top-0 z-20 bg-surface shadow-[0_1px_4px_rgba(0,0,0,0.1)]">
        <div className="px-4 h-14 flex items-center">
          {/* Trái: logo tròn + ô tìm kiếm pill */}
          <div className="flex items-center gap-2 shrink-0 lg:w-[300px]">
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
                aria-label={n.label}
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
          <div className="ml-auto lg:ml-0 lg:w-[300px] flex items-center justify-end gap-2">
            {/* Mobile đã có nút Menu ở thanh dưới */}
            <div className="relative hidden lg:block">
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
                  <div className="dropdown fixed right-3 top-14 mt-1 sm:absolute sm:right-0 sm:top-full sm:mt-2 z-40 w-[min(320px,calc(100vw-24px))] max-h-[calc(100vh-72px)] overflow-y-auto fb-scroll p-3">
                    <div className="font-bold text-2xl px-1 pb-2">Menu</div>
                    <div className="grid grid-cols-2 gap-1">
                      {[...NAV_TOOLS, ...(isLecturer ? NAV_LECTURER : []), ...(isAdmin ? NAV_ADMIN : [])].map((n) => (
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
                className="w-10 h-10 rounded-full ring-2 ring-transparent hover:ring-border transition"
                aria-label="Tài khoản"
                onClick={() => {
                  setAvatarDd((v) => !v)
                  setMenuDd(false)
                }}
              >
                <Avatar src={user?.avatar_url} frame={user?.frame_url} name={myName} size={40} />
              </button>
              {avatarDd && (
                <>
                  <div className="fixed inset-0 z-30" onClick={() => setAvatarDd(false)} />
                  <div className="dropdown fixed right-3 top-14 mt-1 sm:absolute sm:right-0 sm:top-full sm:mt-2 z-40 w-[min(288px,calc(100vw-24px))] p-2">
                    <NavLink
                      to="/me"
                      onClick={() => setAvatarDd(false)}
                      className="dropdown-item !py-2.5"
                    >
                      <Avatar src={user?.avatar_url} frame={user?.frame_url} name={myName} size={38} />
                      <div className="leading-tight">
                        <div className="font-semibold">{myName}</div>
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

      {fullBleed ? (
        /* Key ổn định cho tin nhắn — remount khi đổi hội thoại sẽ làm danh sách nháy và mất vị trí cuộn */
        <main key={inMessages ? '/messages' : path} className="min-w-0">
          <Outlet />
        </main>
      ) : (
        <div className={`grid grid-cols-1 lg:grid-cols-[300px_minmax(0,1fr)] ${path === '/' ? 'xl:grid-cols-[300px_minmax(0,1fr)_300px] 2xl:grid-cols-[360px_minmax(0,1fr)_360px]' : ''}`}>
          <aside className="hidden lg:block">
            <nav aria-label="Menu chính" className="sticky top-14 h-[calc(100vh-56px)] overflow-y-auto fb-scroll p-2 pt-4">
              <NavLink to="/me" className="flex items-center gap-3 rounded-lg px-2 h-[52px] text-[15px] font-medium hover:bg-secondaryBtn/70">
                <Avatar src={user?.avatar_url} frame={user?.frame_url} name={myName} size={36} />
                <span className="truncate">{myName}</span>
              </NavLink>
              {NAV_MAIN.map((n) => <SideLink key={n.to} item={n} />)}
              {isLecturer && (
                <div className="border-t border-border mt-2 pt-2">
                  <div className="px-2 py-1 text-[17px] font-semibold text-textMuted">Giảng viên</div>
                  {NAV_LECTURER.map((n) => <SideLink key={n.to} item={n} />)}
                </div>
              )}
              {isAdmin && (
                <div className="border-t border-border mt-2 pt-2">
                  <div className="px-2 py-1 text-[17px] font-semibold text-textMuted">Quản trị</div>
                  {NAV_ADMIN.map((n) => <SideLink key={n.to} item={n} />)}
                </div>
              )}
              {expanded && NAV_SETTINGS.map((n) => <SideLink key={n.to} item={n} />)}
              <button
                className="flex items-center gap-3 rounded-lg px-2 h-[52px] w-full text-[15px] font-medium hover:bg-secondaryBtn/70"
                aria-expanded={expanded}
                onClick={() => setExpanded((v) => !v)}
              >
                <span className="w-9 h-9 rounded-full bg-secondaryBtn flex items-center justify-center shrink-0">
                  {expanded ? <ChevronUp size={20} /> : <ChevronDown size={20} />}
                </span>
                {expanded ? 'Ẩn bớt' : 'Xem thêm'}
              </button>
            </nav>
          </aside>

          <main key={path} className={`mx-auto w-full ${wide ? 'max-w-[940px]' : 'max-w-[680px]'} min-w-0 px-2 sm:px-4 lg:px-0 pt-4 pb-24 lg:pb-10 space-y-4 animate-fade-in`}>
            <Outlet />
          </main>

          {path === '/' && (
            <aside className="hidden xl:block">
              <div className="sticky top-14 h-[calc(100vh-56px)] overflow-y-auto fb-scroll p-4 pl-2 space-y-4">
                <CheckInWidget />
                <LeaderboardWidget />
                <ContactsWidget />
              </div>
            </aside>
          )}
        </div>
      )}

      <nav
        aria-label="Menu nhanh"
        className={`lg:hidden fixed bottom-0 inset-x-0 z-20 bg-surface border-t border-border ${inThread ? 'hidden' : 'flex'}`}
      >
        {NAV_MOBILE.map((n) => (
          <NavLink
            key={n.to}
            to={n.to}
            end={n.to === '/'}
            className={({ isActive }) =>
              `flex-1 flex flex-col items-center gap-0.5 py-1.5 text-[11px] font-medium ${isActive ? 'text-primary' : 'text-textMuted'}`
            }
          >
            <n.Icon size={22} />
            {n.label}
          </NavLink>
        ))}
        <button className="flex-1 flex flex-col items-center gap-0.5 py-1.5 text-[11px] font-medium text-textMuted" onClick={() => setMenuOpen(true)}>
          <Menu size={22} />
          Menu
        </button>
      </nav>

      {!inMessages && <ChatDock />}

      {menuOpen && (
        <div className="lg:hidden fixed inset-0 z-50">
          <div className="absolute inset-0 bg-black/50" onClick={() => setMenuOpen(false)} />
          <div className="absolute right-0 top-0 bottom-0 w-[min(320px,88vw)] bg-surface p-3 overflow-y-auto">
            <div className="flex items-center justify-between px-1 pb-2">
              <span className="text-2xl font-bold">Menu</span>
              <button className="nav-btn" onClick={() => setMenuOpen(false)} aria-label="Đóng menu">
                <X size={20} />
              </button>
            </div>
            <Link to="/me" className="flex items-center gap-3 rounded-lg p-2 hover:bg-hoverBg">
              <Avatar src={user?.avatar_url} frame={user?.frame_url} name={myName} size={40} />
              <span className="min-w-0">
                <span className="block font-semibold truncate">{myName}</span>
                <span className="block text-xs text-textMuted">Xem trang cá nhân của bạn</span>
              </span>
            </Link>
            {[...NAV_MAIN, ...(isLecturer ? NAV_LECTURER : []), ...(isAdmin ? NAV_ADMIN : []), ...NAV_SETTINGS].map((n) => <SideLink key={n.to} item={n} />)}
            <div className="border-t border-border mt-2 pt-2">
              <button className="dropdown-item w-full" onClick={() => setDark(toggleTheme() === 'dark')}>
                {dark ? <Sun size={18} /> : <Moon size={18} />}
                {dark ? 'Chế độ sáng' : 'Chế độ tối'}
              </button>
              <button className="dropdown-item w-full" onClick={onLogout}>
                <LogOut size={18} /> Đăng xuất
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
