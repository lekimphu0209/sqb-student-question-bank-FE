import { useNavigate } from 'react-router-dom'
import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { notiApi } from '@/api/endpoints'
import type { NotificationItem } from '@/api/types'
import { useInfiniteScroll } from '@/lib/infiniteScroll'
import { Avatar, CardSkeleton, EmptyState, ErrorBox, Spinner, timeAgo, PageHeader } from '@/components/ui'
import { openNotiTarget } from '@/lib/notiTarget'
import { toast } from '@/lib/toast'
import { BellOff } from 'lucide-react'
import NotificationIcon from '@/components/NotificationIcon'

export default function NotificationsPage() {
  const navigate = useNavigate()
  const qc = useQueryClient()

  const q = useInfiniteQuery({
    queryKey: ['notifications'],
    queryFn: ({ pageParam }) => notiApi.list(pageParam, 15),
    initialPageParam: null as string | number | null,
    getNextPageParam: (last) => (last.pagination.has_next ? last.pagination.after : undefined),
  })
  const sentinel = useInfiniteScroll(q)

  const read = useMutation({
    mutationFn: (id: number) => notiApi.read(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['notifications'] })
      qc.invalidateQueries({ queryKey: ['noti-unread'] })
    },
  })
  const readAll = useMutation({
    mutationFn: () => notiApi.readAll(),
    onError: (e: Error) => toast(e.message, 'error'),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['notifications'] })
      qc.invalidateQueries({ queryKey: ['noti-unread'] })
    },
  })

  const items = q.data?.pages.flatMap((p) => p.items) ?? []
  const unread = q.data?.pages[0]?.unread_count ?? 0

  function open(n: NotificationItem) {
    if (!n.read_at) read.mutate(n.notification_id)
    openNotiTarget(n.target?.url, navigate)
  }

  return (
    <>
      <PageHeader title="Thông báo" desc={unread > 0 ? `${unread} thông báo chưa đọc` : undefined}>
        {unread > 0 && (
          <button className="btn-ghost text-sm" onClick={() => readAll.mutate()} disabled={readAll.isPending}>
            Đánh dấu đã đọc tất cả
          </button>
        )}
      </PageHeader>

      {q.isPending && <CardSkeleton />}
      {q.isError && <ErrorBox error={q.error} onRetry={() => q.refetch()} />}
      {q.isSuccess && items.length === 0 && <EmptyState icon={<BellOff size={32} />}>Chưa có thông báo nào.</EmptyState>}

      <div className={items.length ? 'card !p-0 divide-y divide-border overflow-hidden' : ''}>
        {items.map((n) => (
          <button
            key={n.notification_id}
            onClick={() => open(n)}
            className={`w-full text-left flex gap-3 items-start px-4 sm:px-5 py-3.5 transition-colors hover:bg-hoverBg ${!n.read_at ? 'bg-primary/5' : ''}`}
          >
            <div className="relative shrink-0">
              <Avatar src={n.actor?.avatar_url} frame={n.actor?.frame_url} name={n.actor?.full_name ?? 'SQB'} />
              <NotificationIcon type={n.type} />
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-sm font-semibold">{n.title}</div>
              {n.body && <div className="text-sm text-textMuted line-clamp-2">{n.body}</div>}
              <div className="text-xs text-textMuted mt-0.5">{timeAgo(n.created_at)}</div>
            </div>
            {!n.read_at && <span className="w-2 h-2 rounded-full bg-primary mt-2 shrink-0" />}
          </button>
        ))}
      </div>

      <div ref={sentinel} className="py-2 flex justify-center">
        {q.isFetchingNextPage && <Spinner label="" />}
      </div>
    </>
  )
}
