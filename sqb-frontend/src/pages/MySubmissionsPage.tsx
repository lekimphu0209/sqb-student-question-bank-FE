import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useInfiniteQuery } from '@tanstack/react-query'
import { useInfiniteScroll } from '@/lib/infiniteScroll'
import { sessionApi } from '@/api/endpoints'
import type { Submission } from '@/api/types'
import { ErrorBox, Spinner, StatusBadge, timeAgo, PageHeader } from '@/components/ui'
import { ChevronRight, Plus } from 'lucide-react'

// Nhóm trạng thái phục vụ filter — RESOLVED/APPROVED đều nghĩa là đã duyệt xong
function statusGroup(status?: string): 'PENDING' | 'IN_REVIEW' | 'APPROVED' | 'REJECTED' {
  if (status === 'RESOLVED' || status === 'APPROVED') return 'APPROVED'
  if (status === 'IN_REVIEW' || status === 'REVIEWING') return 'IN_REVIEW'
  if (status === 'REJECTED') return 'REJECTED'
  return 'PENDING'
}

const FILTER_LABELS: Record<string, string> = {
  ALL: 'Tất cả',
  PENDING: 'Chờ duyệt',
  IN_REVIEW: 'Đang duyệt',
  APPROVED: 'Đã duyệt',
  REJECTED: 'Từ chối',
}
const FILTER_ORDER = ['ALL', 'PENDING', 'IN_REVIEW', 'APPROVED', 'REJECTED']

// Danh sách phiên đề xuất của SV. Quy tắc icon: chỉ giữ icon nằm trong phần tử
// tương tác được (link/button) — icon trang trí thuần (react/comment count trước đây)
// bị loại bỏ vì user không click được vào chúng.
export default function MySubmissionsPage() {
  const q = useInfiniteQuery({
    queryKey: ['my-submissions'],
    queryFn: ({ pageParam }) => sessionApi.mySubmissions(pageParam, 20),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => (last.pagination?.has_next && last.pagination.after != null ? String(last.pagination.after) : undefined),
  })
  const sentinel = useInfiniteScroll(q)
  const [filter, setFilter] = useState('ALL')

  // Backend trả key 'contents' (số nhiều) — verified live; content/items là fallback phòng thủ
  const items: Submission[] = useMemo(
    () => q.data?.pages.flatMap((p) => p.contents ?? p.content ?? p.items ?? []) ?? [],
    [q.data],
  )

  const counts = useMemo(() => {
    const c: Record<string, number> = { ALL: items.length }
    for (const s of items) {
      const g = statusGroup(s.status)
      c[g] = (c[g] ?? 0) + 1
    }
    return c
  }, [items])

  // Chỉ hiện filter khi có từ 2 nhóm trạng thái trở lên — 1 nhóm thì filter vô nghĩa
  const visibleFilters = FILTER_ORDER.filter((k) => k === 'ALL' || (counts[k] ?? 0) > 0)
  const showFilter = visibleFilters.length > 2
  const filtered = filter === 'ALL' ? items : items.filter((s) => statusGroup(s.status) === filter)

  if (q.isPending) return <Spinner />
  if (q.isError) return <ErrorBox error={q.error} onRetry={() => q.refetch()} />

  return (
    <div className="space-y-4">
      {/* Header: tiêu đề + CTA nghiệp vụ chính — SV vào trang này chủ yếu để theo dõi
          phiên đã nộp hoặc tạo phiên mới */}
      <PageHeader title="Phiên của tôi" desc="Theo dõi các phiên câu hỏi bạn đã gửi và kết quả duyệt.">
        <Link to="/questions/propose" className="btn-primary">
          <Plus size={16} /> Đề xuất câu hỏi
        </Link>
      </PageHeader>

      {items.length === 0 ? (
        // Empty state theo docs D6 §5: phải có gợi ý hành động, không icon trang trí thuần
        <div className="card text-center py-14 px-4 space-y-4">
          <div className="space-y-1.5">
            <p className="font-semibold text-[15px]">Chưa có phiên đề xuất nào</p>
            <p className="text-sm text-textMuted max-w-sm mx-auto leading-relaxed">
              Đề xuất câu hỏi để đóng góp vào ngân hàng câu hỏi của môn học, giảng viên duyệt xong bạn có thể luyện tập và nhận điểm thưởng.
            </p>
          </div>
          <Link to="/questions/propose" className="btn-primary inline-flex items-center gap-1.5">
            <Plus size={16} /> Đề xuất câu hỏi ngay
          </Link>
        </div>
      ) : (
        <>
          {showFilter && (
            <div className="flex gap-1.5 flex-wrap">
              {visibleFilters.map((k) => (
                <button
                  key={k}
                  onClick={() => setFilter(k)}
                  className={`rounded-lg px-3 py-1.5 text-[13px] font-semibold transition-colors ${
                    filter === k
                      ? 'bg-sent text-white'
                      : 'bg-surface border border-border text-textMuted hover:bg-hoverBg'
                  }`}
                >
                  {FILTER_LABELS[k]} ({counts[k]}{q.hasNextPage && '+'})
                </button>
              ))}
            </div>
          )}

          {filtered.length === 0 && !q.hasNextPage && (
            <p className="text-sm text-textMuted text-center py-8">Không có phiên nào ở trạng thái này.</p>
          )}

          <div className={filtered.length ? 'card !p-0 divide-y divide-border overflow-hidden' : ''}>
            {filtered.map((s) => {
              const subjectCode = (s as { subject_code?: string }).subject_code
              return (
                <Link
                  key={s.session_id}
                  to={`/questions/my-submissions/${s.session_id}`}
                  className="group flex items-center gap-3 px-4 sm:px-5 py-4 hover:bg-hoverBg transition-colors"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-semibold truncate">
                        {(s as { title?: string }).title || `Phiên #${s.session_id}`}
                      </span>
                      <StatusBadge status={s.status} />
                    </div>
                    <div className="flex items-center gap-2 min-w-0">
                      {subjectCode && (
                        <span className="chip shrink-0">
                          {subjectCode}
                        </span>
                      )}
                      <span className="text-sm text-textMuted truncate">{s.subject_name}</span>
                    </div>
                    <div className="text-xs text-textMuted">
                      {s.question_counts ?? s.questions_count ?? 0} câu hỏi · {timeAgo(s.created_at)}
                    </div>
                  </div>
                  {/* Chevron nằm trong link card — affordance điều hướng, không phải icon trang trí độc lập */}
                  <ChevronRight
                    size={18}
                    className="shrink-0 text-textMuted group-hover:text-primary group-hover:translate-x-0.5 transition-all"
                  />
                </Link>
              )
            })}
          </div>
          <div ref={sentinel} className="py-2 flex justify-center">{q.isFetchingNextPage && <Spinner label="" />}</div>
        </>
      )}
    </div>
  )
}
