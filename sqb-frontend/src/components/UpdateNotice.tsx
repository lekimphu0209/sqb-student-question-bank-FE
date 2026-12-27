import { useEffect, useState } from 'react'
import { RefreshCw, X } from 'lucide-react'
import { fetchLiveVersion, RUNNING_VERSION } from '@/lib/appVersion'

const EVERY = 5 * 60_000
const MIN_GAP = 60_000

// Thẻ mở từ trước khi deploy vẫn chạy code cũ cho tới khi tải lại: báo để người dùng tự chọn lúc tải.
// Không tự tải lại vì có thể làm mất nội dung đang nhập.
export default function UpdateNotice() {
  const [live, setLive] = useState<string | null>(null)
  const [dismissed, setDismissed] = useState<string | null>(null)

  useEffect(() => {
    if (!RUNNING_VERSION) return // chạy dev, không có file băm
    let alive = true
    let last = 0
    const check = async () => {
      if (document.visibilityState !== 'visible') return
      last = Date.now()
      const v = await fetchLiveVersion()
      if (alive && v) setLive(v)
    }
    const onBack = () => {
      if (Date.now() - last > MIN_GAP) check()
    }
    const timer = setInterval(check, EVERY)
    document.addEventListener('visibilitychange', onBack)
    window.addEventListener('focus', onBack)
    return () => {
      alive = false
      clearInterval(timer)
      document.removeEventListener('visibilitychange', onBack)
      window.removeEventListener('focus', onBack)
    }
  }, [])

  if (!live || live === RUNNING_VERSION || live === dismissed) return null
  return (
    <div
      role="status"
      className="fixed left-4 right-4 sm:right-auto sm:w-96 bottom-20 lg:bottom-4 z-[44] bg-surface text-text rounded-lg border border-border shadow-[0_12px_28px_rgba(0,0,0,0.2)] p-3 flex items-center gap-3 animate-fade-in"
    >
      <div className="flex-1 min-w-0">
        <p className="text-sm font-semibold">Đã có bản mới</p>
        <p className="text-xs text-textMuted">Nội dung đang nhập dở sẽ mất khi tải lại.</p>
      </div>
      <button className="btn-primary !py-1.5 text-sm" onClick={() => window.location.reload()}>
        <RefreshCw size={15} /> Tải lại
      </button>
      <button
        className="w-8 h-8 shrink-0 rounded-full flex items-center justify-center text-textMuted hover:bg-hoverBg"
        onClick={() => setDismissed(live)}
        aria-label="Để sau"
      >
        <X size={18} />
      </button>
    </div>
  )
}
