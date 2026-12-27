import { useSearchParams } from 'react-router-dom'
import { useInfiniteQuery } from '@tanstack/react-query'
import { adminReportApi } from '@/api/endpoints'
import ReportRow from '@/components/ReportRow'
import { CardSkeleton, EmptyState, ErrorBox, PageHeader, Tabs } from '@/components/ui'
import { TARGETS, VIOLATIONS } from '@/lib/moderation'

const TABS = [
  { key: 'PENDING', label: 'Chờ xử lý' },
  { key: 'RESOLVED', label: 'Đã đóng' },
  { key: 'ALL', label: 'Tất cả' },
]

export default function AdminReportsPage() {
  // Bộ lọc nằm trên URL để bấm Quay lại từ trang chi tiết không bị mất
  const [params, setParams] = useSearchParams()
  const status = TABS.some((t) => t.key === params.get('status')) ? params.get('status')! : 'PENDING'
  const target = params.get('target') ?? ''
  const violation = params.get('violation') ?? ''
  const set = (k: string, v: string) =>
    setParams((p) => {
      if (v) p.set(k, v)
      else p.delete(k)
      return p
    }, { replace: true })

  const q = useInfiniteQuery({
    queryKey: ['admin-reports', status, target, violation],
    queryFn: ({ pageParam }) =>
      adminReportApi.list({ status, target_type: target || undefined, violation_type: violation || undefined, after: pageParam, limit: 20 }),
    initialPageParam: null as string | number | null,
    getNextPageParam: (p) => (p.pagination?.has_next ? p.pagination.after : null),
  })
  const items = q.data?.pages.flatMap((p) => p.items ?? []) ?? []

  return (
    <>
      <PageHeader title="Báo cáo vi phạm" desc="Báo cáo của người dùng về bài viết, bình luận và tài khoản." />
      <Tabs tabs={TABS} active={status} onChange={(k) => set('status', k)} />
      <div className="grid grid-cols-2 gap-2">
        <select className="input" aria-label="Loại đối tượng" value={target} onChange={(e) => set('target', e.target.value)}>
          <option value="">Mọi đối tượng</option>
          {Object.entries(TARGETS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <select className="input" aria-label="Loại vi phạm" value={violation} onChange={(e) => set('violation', e.target.value)}>
          <option value="">Mọi vi phạm</option>
          {Object.entries(VIOLATIONS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </div>
      {q.isPending && <CardSkeleton />}
      {q.isError && <ErrorBox error={q.error} onRetry={() => q.refetch()} />}
      {q.isSuccess && items.length === 0 && <EmptyState>{status === 'PENDING' ? 'Không có báo cáo nào đang chờ.' : 'Không có báo cáo nào.'}</EmptyState>}
      {items.length > 0 && <div className="card !p-0 divide-y divide-border">{items.map((r) => <ReportRow key={r.id} r={r} />)}</div>}
      {q.hasNextPage && (
        <button className="btn-ghost w-full" disabled={q.isFetchingNextPage} onClick={() => q.fetchNextPage()}>{q.isFetchingNextPage ? 'Đang tải...' : 'Xem thêm'}</button>
      )}
    </>
  )
}
