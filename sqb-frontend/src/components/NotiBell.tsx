import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Award, BadgeCheck, Bell, BookOpen, CheckCheck, FileQuestion, MessageCircle, ThumbsUp, UserPlus,
} from 'lucide-react'
import { notiApi } from '@/api/endpoints'
import type { NotificationItem } from '@/api/types'
import { Avatar, Spinner, timeAgo } from './ui'

// Icon nhỏ ở góc avatar theo loại thông báo (kiểu FB)
function TypeBadge({ type }: { type: string }) {
  const t = type.toUpperCase()
  const { Icon, bg } = t.includes('LIKE') || t.includes('REACT')
    ? { Icon: ThumbsUp, bg: 'bg-primary' }
    : t.includes('COMMENT')
      ? { Icon: MessageCircle, bg: 'bg-success' }
      : t.includes('FRIEND')
        ? { Icon: UserPlus, bg: 'bg-primary' }
        : t.includes('BADGE') || t.includes('AWARD')
          ? { Icon: Award, bg: 'bg-warning' }
          : t.includes('QUESTION') || t.includes('SESSION')
            ? { Icon: BookOpen, bg: 'bg-danger' }
            : t.includes('APPROVE') || t.includes('RESOLVE')
              ? { Icon: BadgeCheck, bg: 'bg-success' }
              : { Icon: FileQuestion, bg: 'bg-secondaryBtn text-textMuted' }
  return (
    <span className={`absolute -bottom-0.5 -right-0.5 w-5 h-5 rounded-full ${bg} text-white flex items-center justify-center border-2 border-surface`}>
      <Icon size={11} />
    </span>
  )
}

const DAY_MS = 24 * 3600 * 1000

// Chuông thông báo trên navbar: badge đỏ + dropdown 360px tab Tất cả/Chưa đọc
export default function NotiBell() {
  const [open, setOpen] = useState(false)
  const [tab, setTab] = useState<'all' | 'unread'>('all')
  const qc = useQueryClient()
  const navigate = useNavigate()
  const ref = useRef<HTMLDivElement>(null)

  const noti = useQuery({
    queryKey: ['noti-list'],
    queryFn: () => notiApi.list(null, 15),
    refetchInterval: 30_000,
  })
  const unread = noti.data?.unread_count ?? 0

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ['noti-list'] })
    qc.invalidateQueries({ queryKey: ['notifications'] })
  }
  const read = useMutation({
    mutationFn: (id: number) => notiApi.read(id),
    onSuccess: invalidate,
  })
  const readAll = useMutation({
    mutationFn: () => notiApi.readAll(),
    onSuccess: invalidate,
  })

  useEffect(() => {
    if (!open) return
    const h = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', h)
    return () => document.removeEventListener('mousedown', h)
  }, [open])

  const items = noti.data?.items ?? []
  const filtered = tab === 'unread' ? items.filter((n) => !n.read_at) : items
  const fresh = filtered.filter((n) => Date.now() - new Date(n.created_at).getTime() < DAY_MS)
  const older = filtered.filter((n) => Date.now() - new Date(n.created_at).getTime() >= DAY_MS)

  function clickItem(n: NotificationItem) {
    if (!n.read_at) read.mutate(n.notification_id)
    setOpen(false)
    if (n.target?.url) navigate(n.target.url)
  }

  function Row({ n }: { n: NotificationItem }) {
    return (
      <button
        className={`dropdown-item w-full !items-start gap-3 ${!n.read_at ? '' : ''}`}
        onClick={() => clickItem(n)}
      >
        <span className="relative shrink-0">
          <Avatar src={n.actor?.avatar_url} name={n.actor?.full_name ?? '?'} size={40} />
          <TypeBadge type={n.type} />
        </span>
        <span className="flex-1 min-w-0 text-left">
          <span className="block text-sm leading-snug">
            <b>{n.actor?.full_name}</b> {n.title || n.body}
          </span>
          {n.title && n.body && <span className="block text-xs text-textMuted truncate">{n.body}</span>}
          <span className={`block text-xs ${!n.read_at ? 'text-primary font-semibold' : 'text-textMuted'}`}>
            {timeAgo(n.created_at)}
          </span>
        </span>
        {!n.read_at && <span className="w-3 h-3 rounded-full bg-primary shrink-0 self-center" />}
      </button>
    )
  }

  return (
    <div ref={ref} className="relative">
      <button
        className={`nav-btn ${open ? '!bg-primary/10 text-primary' : ''}`}
        aria-label="Thông báo"
        onClick={() => setOpen((v) => !v)}
      >
        <Bell size={20} />
        {unread > 0 && (
          <span className="nav-badge border-2 border-surface">{unread > 99 ? '99+' : unread}</span>
        )}
      </button>

      {open && (
        <div className="dropdown fixed right-3 top-14 mt-1 sm:absolute sm:right-0 sm:top-full sm:mt-2 z-40 w-[min(360px,calc(100vw-24px))] max-h-[80vh] overflow-y-auto fb-scroll p-2">
          <div className="flex items-center justify-between px-2 py-1">
            <h3 className="text-2xl font-bold">Thông báo</h3>
            <button
              className="text-xs text-primary font-medium hover:bg-primary/10 rounded-md px-2 py-1 disabled:opacity-50"
              onClick={() => readAll.mutate()}
              disabled={readAll.isPending || unread === 0}
            >
              <CheckCheck size={13} className="inline -mt-0.5 mr-1" />
              Đánh dấu đã đọc
            </button>
          </div>
          <div className="flex gap-1 px-1 pb-1">
            {(['all', 'unread'] as const).map((t) => (
              <button
                key={t}
                className={`rounded-full px-3 py-1.5 text-sm font-semibold transition-colors duration-150 ${
                  tab === t ? 'bg-primary/10 text-primary' : 'text-textMuted hover:bg-hoverBg'
                }`}
                onClick={() => setTab(t)}
              >
                {t === 'all' ? 'Tất cả' : 'Chưa đọc'}
              </button>
            ))}
          </div>

          {noti.isPending && <Spinner label="" />}
          {noti.isSuccess && filtered.length === 0 && (
            <p className="px-3 py-6 text-center text-sm text-textMuted">
              {tab === 'unread' ? 'Không có thông báo chưa đọc.' : 'Chưa có thông báo nào.'}
            </p>
          )}
          {fresh.length > 0 && (
            <>
              <div className="px-3 pt-1 pb-0.5 text-sm font-semibold">Mới</div>
              {fresh.map((n) => <Row key={n.notification_id} n={n} />)}
            </>
          )}
          {older.length > 0 && (
            <>
              <div className="px-3 pt-1 pb-0.5 text-sm font-semibold">Trước đó</div>
              {older.map((n) => <Row key={n.notification_id} n={n} />)}
            </>
          )}
          <Link
            to="/notifications"
            onClick={() => setOpen(false)}
            className="block text-center text-sm font-semibold text-primary py-2 rounded-md hover:bg-hoverBg"
          >
            Xem tất cả thông báo
          </Link>
        </div>
      )}
    </div>
  )
}
