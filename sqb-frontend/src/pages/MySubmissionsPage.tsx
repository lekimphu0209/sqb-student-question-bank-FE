import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { sessionApi } from '@/api/endpoints'
import { EmptyState, ErrorBox, Spinner, StatusBadge, timeAgo } from '@/components/ui'
import { ClipboardList, MessageCircle, ThumbsUp } from 'lucide-react'

export default function MySubmissionsPage() {
  const q = useQuery({ queryKey: ['my-submissions'], queryFn: () => sessionApi.mySubmissions(null, 20) })

  if (q.isPending) return <Spinner />
  if (q.isError) return <ErrorBox error={q.error} onRetry={() => q.refetch()} />

  // Backend trả key 'contents' (số nhiều) — trước đọc sai key nên list luôn rỗng dù có phiên
  const items = q.data.contents ?? q.data.content ?? q.data.items ?? []

  return (
    <>
      <h1 className="text-xl font-bold">Phiên đề xuất của tôi</h1>
      {items.length === 0 && <EmptyState icon={<ClipboardList size={32} />}>Bạn chưa đề xuất câu hỏi nào.</EmptyState>}
      {items.map((s) => (
        <Link
          key={s.session_id}
          to={`/questions/my-submissions/${s.session_id}`}
          className="card flex items-center justify-between hover:border-primary transition"
        >
          <div className="min-w-0 space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-semibold truncate">{(s as { title?: string }).title || s.subject_name}</span>
              <StatusBadge status={s.status} />
            </div>
            <div className="text-sm text-textMuted">
              {s.question_counts ?? s.questions_count ?? 0} câu · {timeAgo(s.created_at)}
            </div>
          </div>
          <div className="text-sm text-textMuted flex items-center gap-3">
            <span className="inline-flex items-center gap-1"><ThumbsUp size={13} />{s.react_count ?? 0}</span>
            <span className="inline-flex items-center gap-1"><MessageCircle size={13} />{s.comment_count ?? 0}</span>
          </div>
        </Link>
      ))}
    </>
  )
}
