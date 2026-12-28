import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Award, X } from 'lucide-react'
import { ApiError } from '@/api/client'
import { MESSAGES } from '@/i18n/messages'

// Logo chữ SQB — giống favicon, dùng thống nhất navbar/login
export function Logo({ size = 40 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-label="SQB" role="img">
      <rect width="64" height="64" rx="32" fill="#0866FF" />
      <path
        d="M40 24c-1.6-3.2-5-5-9.6-5-5.8 0-9.9 3-9.9 7.9 0 2.4 1.1 4.4 3.2 5.7 1.9 1.2 4.4 1.9 7.5 2.4 4.1.7 6.1 1.6 6.1 3.4 0 2-2.2 3.4-5.7 3.4-3.1 0-5.4-1.4-6.4-3.9l-4.5 2.4c1.7 4 5.8 6.2 11 6.2 6.4 0 10.7-3.2 10.7-8.1 0-2.7-1.2-4.7-3.4-6-1.9-1.2-4.5-1.9-7.7-2.4-3.8-.6-5.7-1.5-5.7-3.2 0-1.7 1.9-3 5-3 2.8 0 4.7 1.2 5.6 3.6z"
        fill="white"
      />
    </svg>
  )
}

// Sau 8s loading chưa xong → hiện hint kết nối chậm (tránh cảm giác treo câm khi backend chậm/down)
function useSlowHint(ms = 8000) {
  const [slow, setSlow] = useState(false)
  useEffect(() => {
    const t = setTimeout(() => setSlow(true), ms)
    return () => clearTimeout(t)
  }, [ms])
  return slow
}

function SlowConnHint({ show }: { show: boolean }) {
  if (!show) return null
  return <p className="text-xs text-textMuted/80 animate-fade-in">Kết nối chậm — vẫn đang thử, vui lòng chờ thêm…</p>
}

export function Spinner({ label = 'Đang tải...' }: { label?: string }) {
  const slow = useSlowHint()
  return (
    <div className="flex flex-col items-center justify-center gap-1.5 py-8 text-textMuted text-sm">
      <div className="flex items-center gap-2">
        <span className="h-5 w-5 animate-spin rounded-full border-2 border-border border-t-primary" />
        {label}
      </div>
      <SlowConnHint show={slow} />
    </div>
  )
}

export function ErrorBox({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  // Lỗi tự tạo trong app (VD "chỉ dành cho giảng viên") phải hiện đúng nội dung, không quy hết về lỗi mạng
  const msg = error instanceof ApiError
    ? `${error.message} (mã ${error.code})`
    : (error instanceof Error && error.message) || MESSAGES.connectionError
  return (
    <div className="card border-danger/40 bg-danger/5 text-danger text-sm flex items-center justify-between gap-3">
      <span>{msg}</span>
      {onRetry && (
        <button className="btn-ghost text-danger" onClick={onRetry}>
          Thử lại
        </button>
      )}
    </div>
  )
}

export function EmptyState({ children = MESSAGES.empty, icon }: { children?: ReactNode; icon?: ReactNode }) {
  return (
    <div className="card text-center text-textMuted text-sm !py-14">
      {icon && (
        <div className="mb-4 mx-auto w-14 h-14 rounded-xl bg-secondaryBtn flex items-center justify-center text-textMuted">
          {icon}
        </div>
      )}
      {children}
    </div>
  )
}

// Màu nền avatar cố định theo tên — mỗi user một tông riêng, không đổi giữa các phiên
const AVATAR_TONES = [
  'bg-[#3A6EA5]',
  'bg-[#2F7F7A]',
  'bg-[#8A6A2F]',
  'bg-[#A65F3C]',
  'bg-[#9C4A55]',
  'bg-[#6B5B95]',
  'bg-[#4A7C59]',
  'bg-[#7A5072]',
] as const

// Backend đôi khi trả media path tương đối (VD: /assets/system-avatar.png cho avatar mặc định hệ thống).
// Path đó host ở backend origin — nếu để nguyên, browser resolve sang origin frontend (Vercel) → 404 ảnh vỡ.
export function resolveMediaUrl(url?: string | null): string | null {
  if (!url) return null
  if (/^https?:\/\//i.test(url) || url.startsWith('data:') || url.startsWith('blob:')) return url
  if (url.startsWith('/')) {
    const base: string = import.meta.env.VITE_API_BASE || '/api/v1'
    // prod: VITE_API_BASE là full URL backend; dev: '/api/v1' tương đối → vẫn phải trỏ backend thật vì /assets không qua proxy vite
    const origin = base.startsWith('http') ? new URL(base).origin : 'https://hieudv.id.vn'
    return `${origin}${url}`
  }
  return url
}

// Media trong response backend khong dong nhat: post moi la object MediaItem,
// chat + post cu la string URL tron (verified live qua GET messages/post).
// Cac helper nay chuan hoa de render duoc ca hai dang.
export type AnyMedia = string | { url?: string; type?: string; thumbnail_url?: string; duration?: number; name?: string } | null | undefined

export function mediaUrl(m: AnyMedia): string {
  if (!m) return ''
  return typeof m === 'string' ? m : m.url ?? ''
}

export function mediaType(m: AnyMedia): 'IMAGE' | 'VIDEO' | 'DOCUMENT' {
  if (m && typeof m !== 'string' && m.type) return m.type as 'IMAGE' | 'VIDEO' | 'DOCUMENT'
  const u = mediaUrl(m).toLowerCase().split('?')[0]
  if (/\.(mp4|webm|mov)$/.test(u)) return 'VIDEO'
  if (/\.(pdf|docx?|pptx?|xlsx?)$/.test(u)) return 'DOCUMENT'
  return 'IMAGE'
}

export function mediaThumb(m: AnyMedia): string | undefined {
  return m && typeof m !== 'string' ? m.thumbnail_url : undefined
}

// Tai file cross-origin (R2 presigned, khong co CORS header — khong fetch blob duoc).
// Backend phuc vu kem Content-Disposition: attachment (verified) nen dieu huong same-tab
// se tai xuong ma khong roi trang. KHONG dung window.open sau await — bi chan popup.
export function downloadFileUrl(url: string) {
  const a = document.createElement('a')
  a.href = url
  a.rel = 'noreferrer'
  document.body.appendChild(a)
  a.click()
  a.remove()
}
export function mediaDuration(m: AnyMedia): number | undefined {
  return m && typeof m !== 'string' ? m.duration : undefined
}

// Ảnh đại diện, kèm khung trang trí mua ở Cửa hàng nếu có. Khung chỉ phủ lên trên, không đổi kích thước bố cục.
export function Avatar({ frame, ...props }: { src?: string | null; name?: string | null; size?: number; frame?: string | null }) {
  const url = resolveMediaUrl(frame)
  const [brokenUrl, setBrokenUrl] = useState<string | null>(null)
  if (!url || url === brokenUrl) return <AvatarImage {...props} />
  const size = props.size ?? 40
  return (
    // Kích thước cố định để hàng flex không kéo giãn khung theo nội dung bên cạnh
    <span className="relative block shrink-0 rounded-full" style={{ width: size, height: size }}>
      <AvatarImage {...props} />
      <img
        src={url}
        alt=""
        data-frame
        onError={() => setBrokenUrl(url)}
        className="absolute left-1/2 top-1/2 w-[124%] h-[124%] max-w-none -translate-x-1/2 -translate-y-1/2 object-contain pointer-events-none"
      />
    </span>
  )
}

function AvatarImage({ src, name, size = 40 }: { src?: string | null; name?: string | null; size?: number }) {
  // Backend hay trả null (display_name nhóm mới tạo, sender hệ thống...) — phòng thủ null
  // thay vì crash cả trang (bug tạo nhóm xong error boundary, reproduce E2E 2026-12-27)
  const safeName = name ?? ''
  // Bỏ phần email, lấy ký tự đầu họ + tên (VD: "Đỗ Hồng Nhân" -> "ĐN")
  const clean = safeName.replace(/@.*$/, '')
  const parts = clean.split(' ').filter(Boolean)
  const initials = parts
    .slice(-2)
    .map((s) => s[0])
    .join('')
    .toUpperCase()
  let hash = 0
  for (const ch of clean) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0
  const tone = AVATAR_TONES[hash % AVATAR_TONES.length]
  // Fallback về avatar chữ cái khi ảnh load lỗi — VD avatar hệ thống /assets/system-avatar.png
  // thực tế backend trả HTML chứ không phải ảnh (file không tồn tại), hoặc link upload chết.
  const [broken, setBroken] = useState(false)
  useEffect(() => setBroken(false), [src])
  const resolved = resolveMediaUrl(src)
  const fallback = (
    <div
      style={{ width: size, height: size, fontSize: size / 2.5 }}
      className={`rounded-full ${tone} text-white font-semibold flex items-center justify-center shrink-0 select-none`}
      aria-label={safeName}
    >
      {initials || '?'}
    </div>
  )
  if (!resolved || broken) return fallback
  return (
    <img
      src={resolved}
      alt={safeName}
      width={size}
      height={size}
      loading="lazy"
      onError={() => setBroken(true)}
      style={{ width: size, height: size }}
      className="rounded-full object-cover shrink-0"
    />
  )
}

// Badge icon với fallback khi ảnh không load được (relative path /badges/*.png)
export function BadgeIcon({ src, name, size = 96 }: { src?: string | null; name?: string | null; size?: number }) {
  const safeName = name ?? ''
  const [error, setError] = useState(false)
  const [loaded, setLoaded] = useState(false)

  // Reset state khi src thay đổi
  useEffect(() => {
    setError(false)
    setLoaded(false)
  }, [src])

  if (!src || error) {
    return (
      <div
        style={{ width: size, height: size }}
        className="rounded-full bg-gradient-to-br from-amber-500 to-amber-700 flex items-center justify-center"
        aria-label={safeName}
      >
        <Award size={size * 0.5} className="text-white" />
      </div>
    )
  }

  return (
    <div className="relative" style={{ width: size, height: size }}>
      {!loaded && (
        <div className="absolute inset-0 rounded-full bg-border/30 animate-pulse" />
      )}
      <img
        src={resolveMediaUrl(src) ?? ''}
        alt={safeName}
        width={size}
        height={size}
        loading="lazy"
        onLoad={() => setLoaded(true)}
        onError={() => setError(true)}
        className={`rounded-full object-contain drop-shadow-md transition-opacity ${loaded ? 'opacity-100' : 'opacity-0'}`}
      />
    </div>
  )
}

export function timeAgo(iso: string) {
  const d = new Date(iso)
  const diff = (Date.now() - d.getTime()) / 1000
  if (diff < 60) return 'Vừa xong'
  if (diff < 3600) return `${Math.floor(diff / 60)} phút`
  if (diff < 86400) return `${Math.floor(diff / 3600)} giờ`
  const yesterday = new Date()
  yesterday.setDate(yesterday.getDate() - 1)
  if (d.toDateString() === yesterday.toDateString())
    return `Hôm qua lúc ${d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}`
  return d.toLocaleDateString('vi-VN')
}

// Số đếm gọn kiểu FB: 1.2K, 3.4N (nghìn), phần thập phân chỉ giữ khi < 10
export function formatCount(n: number) {
  if (n < 1000) return String(n)
  const k = n / 1000
  return `${k < 10 ? k.toFixed(1).replace(/\.0$/, '') : Math.round(k)}K`
}

// Skeleton cho trạng thái loading (yêu cầu phi chức năng)
export function Skeleton({ className = 'h-4 w-full' }: { className?: string }) {
  return <div className={`skeleton ${className}`} />
}

// Fallback toàn màn cho route lazy-load: spinner giữa màn hình
export function PageLoader() {
  return (
    <div className="flex items-center justify-center min-h-[40vh]">
      <span className="h-8 w-8 animate-spin rounded-full border-[3px] border-border border-t-primary" />
    </div>
  )
}

export function CardSkeleton() {
  const slow = useSlowHint()
  return (
    <div className="card space-y-3">
      <div className="flex items-center gap-3">
        <Skeleton className="h-10 w-10 rounded-full" />
        <div className="flex-1 space-y-2">
          <Skeleton className="h-3 w-1/3" />
          <Skeleton className="h-3 w-1/4" />
        </div>
      </div>
      <Skeleton className="h-4 w-full" />
      <Skeleton className="h-4 w-2/3" />
      {slow && <SlowConnHint show />}
    </div>
  )
}

// Tiêu đề trang dùng chung: tên trang, mô tả ngắn, hành động chính bên phải
export function PageHeader({ title, desc, children }: { title: ReactNode; desc?: ReactNode; children?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-3 pb-1">
      <div className="min-w-0">
        <h1 className="page-title">{title}</h1>
        {desc && <p className="text-sm text-textMuted mt-1 max-w-[62ch]">{desc}</p>}
      </div>
      {children && <div className="flex items-center gap-2 shrink-0">{children}</div>}
    </div>
  )
}

export function Tabs({
  tabs,
  active,
  onChange,
}: {
  tabs: { key: string; label: string }[]
  active: string
  onChange: (key: string) => void
}) {
  return (
    <div className="flex gap-1 border-b border-border overflow-x-auto [scrollbar-width:none]" role="tablist">
      {tabs.map((t) => (
        <button
          key={t.key}
          onClick={() => onChange(t.key)}
          role="tab"
          aria-selected={active === t.key}
          className={`px-3 py-2.5 text-sm font-semibold whitespace-nowrap border-b-2 transition-colors ${
            active === t.key ? 'border-primary text-primary' : 'border-transparent text-textMuted hover:text-text'
          }`}
        >
          {t.label}
        </button>
      ))}
    </div>
  )
}

// Các hộp thoại đang mở, cái sau cùng nằm trên
const openModals: HTMLElement[] = []

export function Modal({
  open,
  onClose,
  title,
  children,
}: {
  open: boolean
  onClose: () => void
  title?: string
  children: ReactNode
}) {
  // Esc đóng modal (yêu cầu a11y) — hook phải chạy mọi render (rules of hooks),
  // không được return sớm trước hook khi open=false
  const box = useRef<HTMLDivElement>(null)
  const close = useRef(onClose)
  close.current = onClose
  // Ghi lại nút đã mở hộp thoại ngay lúc render, trước khi autoFocus bên trong chiếm con trỏ
  const opener = useRef<Element | null>(null)
  const wasOpen = useRef(false)
  if (open && !wasOpen.current) opener.current = document.activeElement
  wasOpen.current = open
  useEffect(() => {
    if (!open) return
    const el = box.current!
    const from = opener.current
    openModals.push(el)
    if (!el.contains(document.activeElement)) el.focus()
    const onKey = (e: KeyboardEvent) => {
      if (openModals[openModals.length - 1] !== el) return // chỉ hộp trên cùng nhận phím
      if (e.key === 'Escape' && !e.isComposing) close.current()
      if (e.key !== 'Tab') return
      const items = [...el.querySelectorAll<HTMLElement>('a[href],button:not([disabled]),input:not([disabled]):not([type=hidden]),select:not([disabled]),textarea:not([disabled]),video[controls],[tabindex="0"]')].filter((x) => x.offsetParent !== null)
      if (!items.length) return e.preventDefault()
      const at = document.activeElement
      const first = items[0]
      const last = items[items.length - 1]
      if (!el.contains(at)) { e.preventDefault(); first.focus() }
      else if (e.shiftKey && (at === first || at === el)) { e.preventDefault(); last.focus() }
      else if (!e.shiftKey && at === last) { e.preventDefault(); first.focus() }
    }
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('keydown', onKey)
      openModals.splice(openModals.indexOf(el), 1)
      if (from instanceof HTMLElement && from.isConnected) from.focus({ preventScroll: true })
    }
  }, [open])
  if (!open) return null
  return (
    <div className="fixed inset-0 !m-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/60" onClick={onClose} />
      <div role="dialog"
        ref={box}
        tabIndex={-1}
        aria-modal="true"
        aria-label={title}
        className="relative card !p-0 w-full max-w-[500px] max-h-[90vh] overflow-y-auto overscroll-contain outline-none animate-modal-pop shadow-[0_12px_28px_rgba(0,0,0,0.2)]">
        {title ? (
          <div className="relative flex items-center justify-center border-b border-border px-14 py-3.5">
            <h3 className="font-bold text-xl text-center">{title}</h3>
            <button
              className="absolute right-3 w-9 h-9 rounded-full bg-secondaryBtn hover:bg-secondaryBtnHover flex items-center justify-center transition-colors duration-150"
              onClick={onClose}
              aria-label="Đóng"
            >
              <X size={18} />
            </button>
          </div>
        ) : (
          <button
            className="absolute right-3 top-3 z-10 w-9 h-9 rounded-full bg-secondaryBtn hover:bg-secondaryBtnHover flex items-center justify-center transition-colors duration-150"
            onClick={onClose}
            aria-label="Đóng"
          >
            <X size={18} />
          </button>
        )}
        <div className="p-4 space-y-3">{children}</div>
      </div>
    </div>
  )
}

// Hộp xác nhận cho thao tác khó hoặc không thể hoàn tác. typeToConfirm: bắt gõ lại đúng chuỗi này mới cho bấm.
export function ConfirmModal({
  title,
  children,
  confirmLabel,
  onConfirm,
  onClose,
  pending = false,
  error,
  danger = true,
  typeToConfirm,
}: {
  title: string
  children: ReactNode
  confirmLabel: string
  onConfirm: () => void
  onClose: () => void
  pending?: boolean
  error?: unknown
  danger?: boolean
  typeToConfirm?: string
}) {
  const [typed, setTyped] = useState('')
  const ready = !typeToConfirm || typed.trim() === typeToConfirm.trim()
  return (
    <Modal open onClose={() => !pending && onClose()} title={title}>
      <div className="text-sm space-y-2 break-words">{children}</div>
      {typeToConfirm && (
        <label className="block">
          <span className="label">Gõ <b>{typeToConfirm}</b> để xác nhận</span>
          <input className="input" value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" />
        </label>
      )}
      {error ? <p className="error-text" role="alert">{(error as Error).message}</p> : null}
      <div className="flex justify-end gap-2 pt-1">
        <button className="btn-ghost" onClick={onClose} disabled={pending} autoFocus={!typeToConfirm}>Huỷ</button>
        <button className={danger ? 'btn bg-dangerSolid text-white hover:opacity-90' : 'btn-primary'} onClick={onConfirm} disabled={!ready || pending}>
          {pending ? 'Đang xử lý...' : confirmLabel}
        </button>
      </div>
    </Modal>
  )
}

export function Badge({ children, tone = 'primary' }: { children: ReactNode; tone?: 'primary' | 'muted' | 'success' | 'danger' }) {
  const map = {
    primary: 'bg-primary/10 text-primary',
    muted: 'bg-secondaryBtn text-textMuted',
    success: 'bg-success/10 text-success',
    danger: 'bg-danger/10 text-danger',
  } as const
  return <span className={`inline-flex items-center rounded-md px-2 py-0.5 text-xs font-semibold whitespace-nowrap ${map[tone]}`}>{children}</span>
}

// Trạng thái phiên/câu hỏi dịch sang tiếng Việt — không bao giờ hiển thị enum ALL_CAPS thô ra UI
const SESSION_STATUS_LABELS: Record<string, string> = {
  PENDING: 'Chờ duyệt',
  REVIEWING: 'Đang duyệt', // enum thật của backend theo spec
  IN_REVIEW: 'Đang duyệt',
  APPROVED: 'Đã duyệt',
  REJECTED: 'Từ chối',
  RESOLVED: 'Đã duyệt',
  WITHDRAWN: 'Đã rút',
}

export function statusLabel(status?: string | null): string {
  if (!status) return ''
  return SESSION_STATUS_LABELS[status] ?? status
}

export const ROLE_LABELS: Record<string, string> = { STUDENT: 'Sinh viên', LECTURER: 'Giảng viên', ADMIN: 'Quản trị viên' }

// Ảnh minh hoạ của một phương án trả lời, nếu có
export function OptionImage({ option }: { option: { key: string; media_url?: string | null } }) {
  const src = resolveMediaUrl(option.media_url)
  return src ? <img src={src} alt={`Ảnh phương án ${option.key}`} className="mt-1 max-h-32 max-w-full rounded" /> : null
}

export function StatusBadge({ status }: { status?: string | null }) {
  if (!status) return null
  const tone = status === 'APPROVED' || status === 'RESOLVED' ? 'success' : status === 'REJECTED' ? 'danger' : status === 'PENDING' || status === 'IN_REVIEW' || status === 'REVIEWING' ? 'muted' : 'primary'
  return <Badge tone={tone}>{SESSION_STATUS_LABELS[status] ?? status}</Badge>
}

// Độ khó câu hỏi — map cả dạng chuỗi enum lẫn số (0-4) sang nhãn tiếng Việt
export function difficultyLabel(d?: string | number | null): string {
  if (d === null || d === undefined) return ''
  const map: Record<string, string> = { EASY: 'Dễ', MEDIUM: 'Trung bình', HARD: 'Khó', UNCLASSIFIED: 'Chưa phân loại', '0': 'Rất dễ', '1': 'Dễ', '2': 'Trung bình', '3': 'Khó', '4': 'Rất khó' }
  return map[String(d)] ?? String(d)
}
