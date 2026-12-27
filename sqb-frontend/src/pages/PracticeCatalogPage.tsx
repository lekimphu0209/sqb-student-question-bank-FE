import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useInfiniteQuery } from '@tanstack/react-query'
import { Search, Target } from 'lucide-react'
import { sessionApi } from '@/api/endpoints'
import { useInfiniteScroll } from '@/lib/infiniteScroll'
import { CardSkeleton, EmptyState, ErrorBox, PageHeader, Spinner, timeAgo } from '@/components/ui'

// Danh mục phiên câu hỏi đã duyệt để luyện tập (GET /sessions/practice-catalog)
export default function PracticeCatalogPage() {
  const [kw, setKw] = useState('')
  const [subject, setSubject] = useState('')
  const q = useInfiniteQuery({
    queryKey: ['practice-catalog'],
    queryFn: ({ pageParam }) => sessionApi.practiceCatalog(pageParam, 20),
    initialPageParam: null as string | number | null,
    getNextPageParam: (last) => (last.pagination?.has_next ? last.pagination.after : undefined),
  })
  const sentinel = useInfiniteScroll(q)

  const items = useMemo(() => q.data?.pages.flatMap((p) => p.contents ?? []) ?? [], [q.data])
  const subjects = useMemo(
    () => [...new Map(items.map((s) => [s.subject_code, s.subject_name])).entries()].filter(([code]) => code),
    [items],
  )
  const needle = kw.trim().toLowerCase()
  const shown = items.filter(
    (s) =>
      (!subject || s.subject_code === subject) &&
      (!needle || `${s.title ?? ''} ${s.content ?? ''} ${s.subject_name ?? ''}`.toLowerCase().includes(needle)),
  )

  return (
    <>
      <PageHeader title="Luyện tập" desc="Các phiên câu hỏi đã được giảng viên duyệt. Chọn một phiên để bắt đầu trả lời." />
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-textMuted pointer-events-none" />
          <input
            className="input !pl-9"
            placeholder="Lọc theo tên phiên hoặc môn học"
            aria-label="Lọc phiên luyện tập"
            value={kw}
            onChange={(e) => setKw(e.target.value)}
          />
        </div>
        {subjects.length > 1 && (
          <select className="input sm:!w-64" aria-label="Môn học" value={subject} onChange={(e) => setSubject(e.target.value)}>
            <option value="">Tất cả môn học</option>
            {subjects.map(([code, name]) => (
              <option key={code} value={code}>{code} · {name}</option>
            ))}
          </select>
        )}
      </div>

      {q.isPending && <><CardSkeleton /><CardSkeleton /></>}
      {q.isError && <ErrorBox error={q.error} onRetry={() => q.refetch()} />}
      {q.isSuccess && shown.length === 0 && (
        <EmptyState icon={<Target size={26} />}>
          {items.length === 0 ? 'Chưa có phiên nào được duyệt để luyện tập.' : 'Không có phiên nào khớp bộ lọc.'}
        </EmptyState>
      )}

      {shown.length > 0 && (
        <ul className="card !p-0 divide-y divide-border">
          {shown.map((s) => (
            <li key={s.session_id} className="flex items-center gap-4 px-4 sm:px-5 py-4">
              <div className="flex-1 min-w-0">
                <Link to={`/sessions/${s.session_id}/practice`} className="font-semibold hover:text-primary line-clamp-2 [overflow-wrap:anywhere]">
                  {s.title || `Phiên #${s.session_id}`}
                </Link>
                {s.content && <p className="text-sm text-textMuted line-clamp-1 mt-0.5">{s.content}</p>}
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1.5 text-xs text-textMuted">
                  {s.subject_code && <span className="chip" title={s.subject_name}>{s.subject_code}</span>}
                  <span>{s.question_counts} câu hỏi</span>
                  <span>{timeAgo(s.created_at)}</span>
                </div>
              </div>
              <Link to={`/sessions/${s.session_id}/practice`} className="btn-ghost shrink-0" aria-label={`Luyện tập ${s.title || `phiên ${s.session_id}`}`}>
                Luyện tập
              </Link>
            </li>
          ))}
        </ul>
      )}
      <div ref={sentinel} className="py-2 flex justify-center">{q.isFetchingNextPage && <Spinner label="" />}</div>
    </>
  )
}
