import { useState } from 'react'
import { useParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { practiceApi } from '@/api/endpoints'
import type { AnswerResult, PracticeQuestion } from '@/api/types'
import StarInput from '@/components/StarInput'
import { toast } from '@/lib/toast'
import CommentThread from '@/components/CommentThread'
import { Badge, CardSkeleton, EmptyState, ErrorBox, Spinner, timeAgo , resolveMediaUrl } from '@/components/ui'
import { BarChart3, Check, CheckCircle2, FlagTriangleRight, MessageCircle, Star, ThumbsUp, XCircle } from 'lucide-react'

function QuestionCard({ q, index }: { q: PracticeQuestion; index: number }) {
  const qc = useQueryClient()
  const [selected, setSelected] = useState<string[]>([])
  const [result, setResult] = useState<AnswerResult | null>(null)
  const [rating, setRating] = useState<number | null>(null)
  const [rateComment, setRateComment] = useState('')
  const [rated, setRated] = useState(q.my_interaction?.rated ?? false)
  const [liked, setLiked] = useState(!!q.my_interaction?.my_reaction)
  const [reported, setReported] = useState(q.my_interaction?.reported ?? false)
  const [likeCount, setLikeCount] = useState(q.react_count)
  const [statsOpen, setStatsOpen] = useState(false)
  const [commentsOpen, setCommentsOpen] = useState(false)
  const [ratingsOpen, setRatingsOpen] = useState(false)

  const answered = q.my_interaction?.answered || !!result

  // Like/unlike câu hỏi (POST /react target QUESTION)
  const like = useMutation({
    mutationFn: () => practiceApi.reactQuestion(q.question_id, 'LIKE'),
    onMutate: () => {
      setLiked(!liked)
      setLikeCount((c) => c + (liked ? -1 : 1))
    },
    onSuccess: (d) => {
      setLiked(d.my_reaction != null)
      setLikeCount(d.total_count)
      qc.invalidateQueries({ queryKey: ['practice', 'session'], refetchType: 'none' })
    },
    onError: (e: Error) => {
      setLiked(liked)
      setLikeCount((c) => c + (liked ? 1 : -1))
      toast(e.message, 'error')
    },
  })

  // Thống kê câu hỏi sau khi đã trả lời (GET /questions/{id}/statistics)
  const stats = useQuery({
    queryKey: ['q-stats', q.question_id],
    queryFn: () => practiceApi.statistics(q.question_id),
    enabled: statsOpen,
  })

  // Danh sách đánh giá câu hỏi (GET /questions/{id}/ratings)
  const ratings = useQuery({
    queryKey: ['q-ratings', q.question_id],
    queryFn: () => practiceApi.ratings(q.question_id),
    enabled: ratingsOpen,
  })

  const answer = useMutation({
    mutationFn: () => practiceApi.answer(q.question_id, selected, q.updated_at),
    onSuccess: (d) => {
      setResult(d)
      qc.invalidateQueries({ queryKey: ['practice', 'session'] })
    },
  })

  const rate = useMutation({
    mutationFn: () => practiceApi.rate(q.question_id, rating!, rateComment.trim() || undefined),
    onSuccess: () => {
      setRated(true)
      qc.invalidateQueries({ queryKey: ['q-ratings', q.question_id] })
      qc.invalidateQueries({ queryKey: ['practice', 'session'] })
    },
  })

  // Báo câu hỏi sai (PUT /questions/{id}/report): phiếu tới giảng viên ở Minigame > Xử lý báo lỗi
  const [reportOpen, setReportOpen] = useState(false)
  const [reportText, setReportText] = useState('')
  const report = useMutation({
    mutationFn: () => practiceApi.report(q.question_id, reportText.trim()),
    onSuccess: () => {
      setReportOpen(false)
      setReportText('')
      setReported(true)
      qc.invalidateQueries({ queryKey: ['my-error-reports'] })
      toast('Đã gửi báo lỗi tới giảng viên', 'success')
    },
  })

  const toggle = (key: string) =>
    setSelected((s) => (s.includes(key) ? s.filter((x) => x !== key) : [...s, key]))

  const correctKey = result?.correct_answer ?? q.hidden_fields?.correct_answer

  return (
    <div className="card space-y-3">
      <div className="flex items-center justify-between gap-2">
        <span className="font-semibold">Câu {index + 1}</span>
        <div className="flex gap-1">
          {q.source === 'LLM' && <Badge tone="muted">AI</Badge>}
        </div>
      </div>

      <p className="whitespace-pre-wrap text-[15px]">{q.content}</p>
      {q.image_urls?.map((u, i) => (
        <img key={i} src={resolveMediaUrl(u) ?? ''} alt="" className="max-h-64 rounded-md" />
      ))}

      <div className="space-y-2">
        {q.options.map((o) => {
          const isSel = selected.includes(o.key)
          const showCorrect = answered && correctKey === o.key
          const showWrong = answered && isSel && result && !result.is_correct && correctKey !== o.key
          return (
            <label
              key={o.key}
              className={`flex items-start gap-2 rounded-lg border p-2.5 text-sm cursor-pointer transition-colors ${
                showCorrect
                  ? 'border-success bg-success/10'
                  : showWrong
                    ? 'border-danger bg-danger/10'
                    : isSel
                      ? 'border-primary bg-primary/5'
                      : 'border-border hover:bg-hoverBg'
              }`}
            >
              <input
                type="checkbox"
                className="mt-0.5 accent-primary"
                checked={isSel}
                disabled={answered}
                onChange={() => toggle(o.key)}
              />
              <span>
                <b>{o.key}.</b> {o.text}
                {o.media_url && <img src={resolveMediaUrl(o.media_url) ?? ''} alt="" className="mt-1 max-h-32 rounded" />}
              </span>
            </label>
          )
        })}
      </div>

      {!answered && (
        <button className="btn-primary" disabled={selected.length === 0 || answer.isPending} onClick={() => answer.mutate()}>
          {answer.isPending ? 'Đang nộp...' : 'Trả lời'}
        </button>
      )}
      {answer.isError && <p className="error-text">{(answer.error as Error).message}</p>}

      {result && (
        <div className={`rounded-lg p-3 text-sm ${result.is_correct ? 'bg-success/10 text-success' : 'bg-danger/10 text-danger'}`}>
          <b className="flex items-center gap-1">
            {result.is_correct ? <><CheckCircle2 size={16} /> Chính xác!</> : <><XCircle size={16} /> Sai rồi.</>}
          </b>
          {!result.is_correct && <span className="ml-1">Đáp án đúng: {result.correct_answer}</span>}
          {result.explanation && <p className="mt-1 text-text">{result.explanation}</p>}
        </div>
      )}
      {!result && answered && q.hidden_fields?.explanation && (
        <div className="rounded-lg p-3 text-sm bg-bg">
          <b>Giải thích:</b> {q.hidden_fields.explanation}
        </div>
      )}

      {/* Đánh giá: API dùng thang 0-4, ứng với 1-5 sao */}
      {answered && !rated && (
        <div className="border-t border-border pt-3 space-y-2">
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span>Đánh giá câu hỏi:</span>
            <StarInput label="Đánh giá câu hỏi" value={rating === null ? 0 : rating + 1} onChange={(n) => setRating(n - 1)} />
          </div>
          <input
            className="input"
            placeholder="Nhận xét (tuỳ chọn)" aria-label="Nhận xét"
            maxLength={500}
            value={rateComment}
            onChange={(e) => setRateComment(e.target.value)}
          />
          <button className="btn-ghost" disabled={rating === null || rate.isPending} onClick={() => rate.mutate()}>
            {rate.isPending ? 'Đang gửi...' : 'Gửi đánh giá'}
          </button>
          {rate.isError && <p className="error-text">{(rate.error as Error).message}</p>}
        </div>
      )}
      {rated && (
        <p className="text-xs text-textMuted flex items-center gap-1">
          <Check size={13} /> Bạn đã đánh giá câu hỏi này.
        </p>
      )}

      {reportOpen && (
        <div className="rounded-lg border border-border p-3 space-y-2">
          <textarea
            className="input min-h-[70px]" aria-label="Mô tả lỗi" placeholder="Câu này sai ở đâu?" maxLength={500}
            value={reportText} onChange={(e) => setReportText(e.target.value)}
          />
          {report.isError && <p className="error-text">{(report.error as Error).message}</p>}
          <div className="flex justify-end gap-2">
            <button className="btn-ghost" onClick={() => setReportOpen(false)}>Huỷ</button>
            <button className="btn-primary" disabled={!reportText.trim() || report.isPending} onClick={() => report.mutate()}>
              {report.isPending ? 'Đang gửi...' : 'Gửi báo lỗi'}
            </button>
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-1 text-xs text-textMuted border-t border-border pt-2">
        <button
          className={`btn-ghost !px-2 !py-1 text-xs inline-flex items-center gap-1 ${liked ? 'text-primary' : ''}`}
          onClick={() => like.mutate()}
          disabled={like.isPending}
          aria-label={`Thích, ${likeCount} lượt`}
          aria-pressed={liked}
        >
          <ThumbsUp size={13} className={liked ? 'fill-current' : ''} />
          {likeCount}
        </button>
        <button
          className="btn-ghost !px-2 !py-1 text-xs inline-flex items-center gap-1"
          onClick={() => setCommentsOpen((v) => !v)}
        >
          <MessageCircle size={13} />
          {q.comment_count} bình luận
        </button>
        {answered && (
          <button
            className="btn-ghost !px-2 !py-1 text-xs inline-flex items-center gap-1"
            onClick={() => setStatsOpen((v) => !v)}
          >
            <BarChart3 size={13} />
            Thống kê
          </button>
        )}
        {reported && <span className="inline-flex items-center gap-1 px-2"><FlagTriangleRight size={13} /> Đã báo lỗi</span>}
        {answered && !reported && q.my_interaction?.can_report !== false && (
          <button className="btn-ghost !px-2 !py-1 text-xs inline-flex items-center gap-1" aria-expanded={reportOpen} onClick={() => setReportOpen((v) => !v)}>
            <FlagTriangleRight size={13} /> Báo lỗi
          </button>
        )}
        <button
          className="btn-ghost !px-2 !py-1 text-xs inline-flex items-center gap-1 ml-auto"
          onClick={() => setRatingsOpen((v) => !v)}
        >
          <Star size={12} />
          {q.rating_count} đánh giá
        </button>
      </div>

      {statsOpen && (
        <div className="rounded-lg bg-bg p-3 space-y-2 text-sm">
          {stats.isPending && <Spinner label="" />}
          {stats.isError && <ErrorBox error={stats.error} onRetry={() => stats.refetch()} />}
          {stats.data && (
            <>
              <div className="font-semibold">
                {stats.data.total_answer} lượt trả lời ·{' '}
                {Math.round(stats.data.correct_rate <= 1 ? stats.data.correct_rate * 100 : stats.data.correct_rate)}% đúng
              </div>
              {Object.entries(stats.data.option_distribution ?? {}).map(([k, v]) => {
                const pct = stats.data.total_answer ? Math.round((v / stats.data.total_answer) * 100) : 0
                return (
                  <div key={k} className="flex items-center gap-2">
                    <span className="w-4 font-semibold">{k}</span>
                    <div className="flex-1 h-2 rounded bg-border/60 overflow-hidden">
                      <div className="h-full bg-primary" style={{ width: `${pct}%` }} />
                    </div>
                    <span className="w-16 text-right text-xs text-textMuted">
                      {v} ({pct}%)
                    </span>
                  </div>
                )
              })}
              <div className="text-xs text-textMuted">
                Đánh giá TB {stats.data.rating_summary?.total_ratings ? `${(stats.data.rating_summary.avg_rating + 1).toFixed(1)}/5` : '—'} ·{' '}
                {stats.data.rating_summary?.total_ratings ?? 0} lượt
              </div>
            </>
          )}
        </div>
      )}
      {ratingsOpen && (
        <div className="rounded-lg bg-bg p-3 space-y-2 text-sm">
          {ratings.isPending && <Spinner label="" />}
          {ratings.isError && <ErrorBox error={ratings.error} onRetry={() => ratings.refetch()} />}
          {ratings.data && ratings.data.items.length === 0 && (
            <p className="text-xs text-textMuted">Chưa có đánh giá nào.</p>
          )}
          {ratings.data?.items.map((r, i) => (
            <div key={i} className="border-b border-border last:border-0 pb-2 last:pb-0">
              <div className="flex items-center gap-2 text-xs">
                <span className="inline-flex items-center gap-0.5 text-warningText font-semibold">
                  <Star size={12} className="fill-current" /> {r.rating + 1}/5
                </span>
                {r.is_error && (
                  <span className="inline-flex items-center gap-1 text-danger">
                    <FlagTriangleRight size={12} /> báo lỗi
                  </span>
                )}
                <span className="ml-auto text-textMuted">{r.created_at ? timeAgo(r.created_at) : ''}</span>
              </div>
              {r.comment && <p className="text-xs mt-0.5">{r.comment}</p>}
            </div>
          ))}
        </div>
      )}
      {commentsOpen && <CommentThread targetType="QUESTION" targetId={q.question_id} />}
    </div>
  )
}

export default function PracticePage() {
  const { id } = useParams()
  const q = useQuery({
    queryKey: ['practice', 'session', id],
    queryFn: () => practiceApi.questions(id!),
    enabled: !!id,
  })

  if (q.isPending) return <CardSkeleton />
  if (q.isError) return <ErrorBox error={q.error} onRetry={() => q.refetch()} />

  const s = q.data
  return (
    <>
      <div className="card">
        <h1 className="page-title">{s.title || `Phiên #${s.session_id}`}</h1>
        <p className="text-sm text-textMuted">
          {s.subject_code} · {s.subject_name} · {s.total_questions} câu hỏi
        </p>
        {s.content && <p className="text-sm mt-1">{s.content}</p>}
      </div>

      {s.questions.length === 0 && <EmptyState>Phiên này chưa có câu hỏi nào được duyệt.</EmptyState>}
      {s.questions.map((question, i) => (
        <QuestionCard key={question.question_id} q={question} index={i} />
      ))}
    </>
  )
}
