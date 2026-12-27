import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { reviewApi, sessionApi, subjectApi } from '@/api/endpoints'
import { useInfiniteScroll } from '@/lib/infiniteScroll'
import { Avatar, Badge, CardSkeleton, EmptyState, ErrorBox, Spinner, StatusBadge, Tabs, timeAgo, PageHeader } from '@/components/ui'
import { ChevronRight } from 'lucide-react'

const SORTS = [
  { key: '', label: 'Mới nhất' },
  { key: 'REACTS', label: 'Nhiều tương tác' },
  { key: 'RATINGS', label: 'Đánh giá cao' },
  { key: 'CREATED', label: 'Cũ nhất' },
]

// Backend không có danh sách phiên đã chốt riêng cho giảng viên, nên lấy từ kho luyện tập
function ResolvedSessions() {
  const q = useInfiniteQuery({
    queryKey: ['practice-catalog'],
    queryFn: ({ pageParam }) => sessionApi.practiceCatalog(pageParam, 20),
    initialPageParam: null as string | number | null,
    getNextPageParam: (last) => (last.pagination?.has_next ? last.pagination.after : undefined),
  })
  const sentinel = useInfiniteScroll(q)
  const items = q.data?.pages.flatMap((p) => p.contents ?? []) ?? []
  return (
    <>
      <p className="text-sm text-textMuted">Mở phiên để chấm sao và nhận xét từng câu. Bạn chỉ xem được phiên của lớp mình phụ trách.</p>
      {q.isPending && <CardSkeleton />}
      {q.isError && <ErrorBox error={q.error} onRetry={() => q.refetch()} />}
      {q.isSuccess && items.length === 0 && <EmptyState>Chưa có phiên nào được chốt.</EmptyState>}
      {items.map((s) => (
        <Link key={s.session_id} to={`/lecturer/review/${s.session_id}`} className="card group flex items-center gap-3 hover:border-primary/40 transition-colors">
          <div className="flex-1 min-w-0">
            <div className="font-semibold line-clamp-2 [overflow-wrap:anywhere]">{s.title || `Phiên #${s.session_id}`}</div>
            <div className="text-xs text-textMuted">{s.subject_code} · {s.question_counts} câu · {timeAgo(s.created_at)}</div>
          </div>
          <ChevronRight size={18} className="shrink-0 text-textMuted group-hover:text-primary" />
        </Link>
      ))}
      <div ref={sentinel} className="py-2 flex justify-center">{q.isFetchingNextPage && <Spinner label="" />}</div>
    </>
  )
}

export default function LecturerReviewPage() {
  const [tab, setTab] = useState('pending')
  return (
    <>
      <PageHeader title="Duyệt câu hỏi" desc="Xem, chấm điểm và chọn câu hỏi sinh viên đề xuất vào ngân hàng đề." />
      <Tabs tabs={[{ key: 'pending', label: 'Chờ duyệt' }, { key: 'done', label: 'Đã chốt' }]} active={tab} onChange={setTab} />
      {tab === 'pending' ? <PendingSessions /> : <ResolvedSessions />}
    </>
  )
}

function PendingSessions() {
  const [subjectId, setSubjectId] = useState<number | ''>('')
  const [sortBy, setSortBy] = useState('')
  const subjects = useQuery({ queryKey: ['subjects'], queryFn: subjectApi.all })

  const q = useInfiniteQuery({
    queryKey: ['pending-sessions', subjectId, sortBy],
    queryFn: ({ pageParam }) => reviewApi.pending(pageParam, 10, subjectId || undefined, sortBy || undefined),
    initialPageParam: null as string | number | null,
    getNextPageParam: (last) => (last.pagination.has_next ? last.pagination.after : undefined),
  })
  const sentinel = useInfiniteScroll(q)

  const items = q.data?.pages.flatMap((p) => p.items) ?? []

  return (
    <>
      <div className="card flex flex-wrap gap-3">
        <select className="input w-auto" value={subjectId} onChange={(e) => setSubjectId(Number(e.target.value) || '')}>
          <option value="">Tất cả môn</option>
          {subjects.data?.map((s) => (
            <option key={s.subject_id} value={s.subject_id}>
              {s.code} - {s.name}
            </option>
          ))}
        </select>
        <select className="input w-auto" value={sortBy} onChange={(e) => setSortBy(e.target.value)}>
          {SORTS.map((s) => (
            <option key={s.key} value={s.key}>{s.label}</option>
          ))}
        </select>
      </div>

      {q.isPending && <CardSkeleton />}
      {q.isError && <ErrorBox error={q.error} onRetry={() => q.refetch()} />}
      {q.isSuccess && items.length === 0 && <EmptyState>Không có phiên nào chờ duyệt.</EmptyState>}

      {items.map((s) => (
        <Link
          key={s.session_id}
          to={`/lecturer/review/${s.session_id}`}
          className="card group flex items-center gap-3 hover:border-primary/40 transition-colors"
        >
          <div className="flex-1 min-w-0 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Avatar src={s.author?.avatar_url} name={s.author?.full_name ?? '?'} size={32} />
                <div className="min-w-0">
                  <div className="text-sm font-semibold truncate">{s.author?.full_name}</div>
                  <div className="text-xs text-textMuted">{timeAgo(s.created_at)}</div>
                </div>
              </div>
              <StatusBadge status={s.status} />
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-semibold text-[15px]">{s.title || s.topic || `Phiên #${s.session_id}`}</span>
              {s.subject_code && <Badge tone="muted">{s.subject_code}</Badge>}
              {s.class_code && <span className="text-xs text-textMuted">Lớp {s.class_code}</span>}
            </div>
            {s.content && <p className="text-sm text-textMuted line-clamp-2">{s.content}</p>}
          </div>
          <ChevronRight size={18} className="shrink-0 text-textMuted group-hover:text-primary group-hover:translate-x-0.5 transition-all" />
        </Link>
      ))}

      <div ref={sentinel} className="py-2 flex justify-center">
        {q.isFetchingNextPage && <Spinner label="" />}
      </div>
    </>
  )
}
