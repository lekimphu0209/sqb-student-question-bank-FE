import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { practiceApi, reviewApi } from '@/api/endpoints'
import type { PracticeOption, PracticeQuestion, ReviewQuestion } from '@/api/types'
import { CardSkeleton, EmptyState, ErrorBox, Modal, StatusBadge } from '@/components/ui'
import { AlertTriangle, ArrowLeft, Bug, Check, Pencil, Sparkles, X } from 'lucide-react'

// Backend trả refined dạng object tự do (openapi: {}) — bóc phòng thủ, thiếu field thì bỏ qua thay vì crash
interface RefinedQuestion {
  content?: string
  options?: { key: string; text: string; is_correct?: boolean }[]
  correct_answer?: string
  explanation?: string
}

function normalizeRefined(raw: unknown): RefinedQuestion {
  if (!raw || typeof raw !== 'object') return {}
  const r = raw as Record<string, any>
  return {
    content: typeof r.content === 'string' ? r.content : undefined,
    options: Array.isArray(r.options)
      ? r.options.map((o: any) => ({
          key: String(o?.key ?? ''),
          text: String(o?.text ?? ''),
          is_correct: typeof o?.is_correct === 'boolean' ? o.is_correct : undefined,
        }))
      : undefined,
    correct_answer: typeof r.correct_answer === 'string' ? r.correct_answer : undefined,
    explanation: typeof r.explanation === 'string' ? r.explanation : undefined,
  }
}

// Một dòng so sánh trước/sau — highlight vàng khi AI thay đổi field (hallucination audit):
// GV phải thấy rõ AI sửa gì trước khi bấm áp dụng, thay vì đọc raw JSON như trước
function DiffLine({ label, before, after }: { label: string; before?: string; after?: string }) {
  if (after === undefined) return null // AI không đề xuất sửa field này
  const changed = after !== (before ?? '')
  return (
    <div className={`rounded px-2 py-1.5 text-xs space-y-1 ${changed ? 'bg-warning/10 border border-warning/30' : 'bg-bg'}`}>
      <div className="font-semibold text-textMuted">
        {label}
        {changed && <span className="text-warning"> · AI thay đổi</span>}
      </div>
      {changed && !!before && <div className="line-through text-danger/80 whitespace-pre-wrap">{before}</div>}
      <div className={`whitespace-pre-wrap ${changed ? 'text-success font-medium' : ''}`}>
        {after || <i className="text-textMuted">(trống)</i>}
      </div>
    </div>
  )
}

// Panel AI gợi ý + thẩm định báo lỗi (Game 5) cho từng câu hỏi
function QuestionExtras({ q, onChanged }: { q: ReviewQuestion; onChanged: () => void }) {
  const [showErrors, setShowErrors] = useState(false)
  const [aiRefined, setAiRefined] = useState<unknown>(null)
  const [aiErr, setAiErr] = useState<string | null>(null)
  const [note, setNote] = useState<Record<number, string>>({})

  const ratings = useQuery({
    queryKey: ['question-ratings', q.question_id],
    queryFn: () => practiceApi.ratings(q.question_id),
    enabled: showErrors,
  })

  // AI: gợi ý chỉnh sửa câu hỏi -> xem diff trước -> áp dụng
  const refine = useMutation({
    mutationFn: () => reviewApi.aiRefine(q.question_id),
    onSuccess: (d) => {
      setAiErr(null)
      setAiRefined(d.refined ?? d)
    },
    onError: (e: Error) => setAiErr(e.message),
  })
  const apply = useMutation({
    // Gửi nguyên object backend trả về — không qua vòng JSON.stringify/parse (tránh méo shape)
    mutationFn: () => reviewApi.aiApply(q.question_id, aiRefined),
    onSuccess: () => {
      setAiRefined(null)
      onChanged()
    },
    onError: (e: Error) => setAiErr(e.message),
  })

  // Game 5: xác nhận / bác bỏ báo lỗi câu hỏi
  const reviewErr = useMutation({
    mutationFn: ({ uid, isErr }: { uid: number; isErr: boolean }) =>
      reviewApi.reviewError(q.question_id, uid, isErr, note[uid]?.trim() || undefined),
    onSuccess: () => ratings.refetch(),
    onError: (e: Error) => setAiErr(e.message),
  })

  const errorRatings = (ratings.data?.items ?? []).filter((r) => r.is_error || r.rating === 0)

  return (
    <div className="space-y-2 pt-1">
      <div className="flex gap-2">
        <button
          className="btn-ghost text-xs flex items-center gap-1"
          onClick={() => refine.mutate()}
          disabled={refine.isPending}
        >
          <Sparkles size={13} /> {refine.isPending ? 'AI đang gợi ý...' : 'AI gợi ý sửa'}
        </button>
        <button
          className="btn-ghost text-xs flex items-center gap-1"
          onClick={() => setShowErrors((v) => !v)}
        >
          <Bug size={13} /> {showErrors ? 'Ẩn báo lỗi' : 'Báo lỗi từ SV'}
        </button>
      </div>

      {aiErr && <p className="error-text">{aiErr}</p>}
      {aiRefined != null &&
        (() => {
          const ref = normalizeRefined(aiRefined)
          const correctKey = ref.correct_answer ?? ref.options?.find((o) => o.is_correct)?.key
          const hasContent =
            ref.content !== undefined || ref.options !== undefined || correctKey !== undefined || ref.explanation !== undefined
          if (!hasContent)
            return (
              <div className="rounded-lg border border-warning/30 bg-warning/5 p-2.5 space-y-2">
                <p className="text-xs text-warning">AI trả về dữ liệu không đúng định dạng câu hỏi — không thể áp dụng.</p>
                <pre className="text-[11px] bg-bg rounded p-2 overflow-x-auto whitespace-pre-wrap max-h-40">
                  {JSON.stringify(aiRefined, null, 2)}
                </pre>
                <button className="btn-ghost text-xs" onClick={() => setAiRefined(null)}>
                  Đóng
                </button>
              </div>
            )
          return (
            <div className="rounded-lg border border-primary/30 bg-primary/5 p-2.5 space-y-2">
              <div className="text-xs font-semibold flex items-center gap-1 text-primary">
                <Sparkles size={12} /> Gợi ý của AI — kiểm tra kỹ trước khi áp dụng
              </div>
              <DiffLine label="Nội dung câu hỏi" before={q.content} after={ref.content} />
              {ref.options?.map((o) => {
                const orig = q.options.find((x) => x.key === o.key)
                return <DiffLine key={o.key || o.text} label={`Phương án ${o.key}`} before={orig?.text} after={o.text} />
              })}
              {correctKey !== undefined && correctKey !== q.correct_answer && (
                <div className="rounded px-2 py-1.5 text-xs bg-warning/10 border border-warning/30">
                  Đáp án đúng đổi: <b className="text-danger line-through">{q.correct_answer}</b>
                  {' → '}
                  <b className="text-success">{correctKey}</b>
                </div>
              )}
              <DiffLine label="Giải thích" before={q.explanation} after={ref.explanation} />
              <div className="flex gap-2 pt-1">
                <button className="btn-ghost text-xs" onClick={() => setAiRefined(null)}>
                  Bỏ qua
                </button>
                <button className="btn-primary !py-1 text-xs" disabled={apply.isPending} onClick={() => apply.mutate()}>
                  {apply.isPending ? 'Đang áp dụng...' : 'Áp dụng gợi ý AI'}
                </button>
              </div>
            </div>
          )
        })()}

      {showErrors && (
        <div className="space-y-2">
          {ratings.isPending && <CardSkeleton />}
          {ratings.isError && <ErrorBox error={ratings.error} onRetry={() => ratings.refetch()} />}
          {ratings.isSuccess && errorRatings.length === 0 && (
            <p className="text-xs text-textMuted">Chưa có báo lỗi nào.</p>
          )}
          {errorRatings.map((r) => (
            <div key={r.user_id} className="rounded border border-warning/40 bg-warning/5 px-3 py-2 space-y-1.5">
              <div className="text-xs">
                <b>User #{r.user_id}</b> · {r.rating}★{r.is_error && ' · báo lỗi'}
                {r.comment && <span className="text-textMuted"> — “{r.comment}”</span>}
              </div>
              <input
                className="input !py-1 text-xs"
                placeholder="Ghi chú thẩm định (tuỳ chọn)"
                value={note[r.user_id] ?? ''}
                onChange={(e) => setNote((n) => ({ ...n, [r.user_id]: e.target.value }))}
              />
              <div className="flex gap-2">
                <button
                  className="btn-primary !py-0.5 !px-2 text-xs"
                  disabled={reviewErr.isPending}
                  onClick={() => reviewErr.mutate({ uid: r.user_id, isErr: true })}
                >
                  Xác nhận lỗi
                </button>
                <button
                  className="btn-ghost !py-0.5 !px-2 text-xs"
                  disabled={reviewErr.isPending}
                  onClick={() => reviewErr.mutate({ uid: r.user_id, isErr: false })}
                >
                  Bác bỏ
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

// Modal sửa câu hỏi trước khi duyệt (PUT /questions/{id})
function EditQuestionModal({
  q,
  onClose,
  onSaved,
}: {
  q: ReviewQuestion
  onClose: () => void
  onSaved: () => void
}) {
  const [content, setContent] = useState(q.content)
  const [opts, setOpts] = useState<PracticeOption[]>(q.options.map((o) => ({ ...o })))
  const [explanation, setExplanation] = useState(q.explanation ?? '')
  const [err, setErr] = useState<string | null>(null)

  const save = useMutation({
    mutationFn: () => {
      const body = {
        content: content.trim(),
        options: opts,
        correct_answer: opts.find((o) => o.is_correct)?.key ?? q.correct_answer,
        explanation: explanation.trim(),
      }
      return reviewApi.editQuestion(q.question_id, body as Partial<PracticeQuestion>)
    },
    onSuccess: onSaved,
    onError: (e: Error) => setErr(e.message),
  })

  return (
    <Modal open onClose={onClose} title={`Sửa câu #${q.question_id}`}>
      <div className="space-y-3">
        <div>
          <label className="label">Nội dung câu hỏi</label>
          <textarea className="input min-h-[80px]" value={content} onChange={(e) => setContent(e.target.value)} />
        </div>
        <div>
          <label className="label">Đáp án (chọn đáp án đúng)</label>
          <div className="space-y-2">
            {opts.map((o, i) => (
              <div key={o.key} className="flex items-center gap-2">
                <input
                  type="radio"
                  name="correct"
                  className="accent-success"
                  checked={!!o.is_correct}
                  onChange={() => setOpts((s) => s.map((x, j) => ({ ...x, is_correct: j === i })))}
                />
                <span className="font-semibold text-sm w-4">{o.key}.</span>
                <input
                  className="input !py-1.5 text-sm"
                  value={o.text}
                  onChange={(e) => setOpts((s) => s.map((x, j) => (j === i ? { ...x, text: e.target.value } : x)))}
                />
              </div>
            ))}
          </div>
        </div>
        <div>
          <label className="label">Giải thích</label>
          <textarea
            className="input min-h-[60px]"
            value={explanation}
            onChange={(e) => setExplanation(e.target.value)}
          />
        </div>
        {err && <p className="error-text">{err}</p>}
        <div className="flex justify-end gap-2">
          <button className="btn-ghost" onClick={onClose}>
            Huỷ
          </button>
          <button className="btn-primary" disabled={!content.trim() || save.isPending} onClick={() => save.mutate()}>
            {save.isPending ? 'Đang lưu...' : 'Lưu thay đổi'}
          </button>
        </div>
      </div>
    </Modal>
  )
}

function QuestionReviewCard({
  q,
  selected,
  onToggle,
  onEdit,
  onChanged,
}: {
  q: ReviewQuestion
  selected: boolean
  onToggle: () => void
  onEdit: () => void
  onChanged: () => void
}) {
  const reviewed = !!q.status && q.status !== 'PENDING'
  return (
    <div className={`card space-y-2 ${reviewed ? 'opacity-70' : ''}`}>
      <div className="flex items-start gap-3">
        <input
          type="checkbox"
          className="mt-1 w-4 h-4 accent-primary"
          checked={selected}
          disabled={reviewed}
          onChange={onToggle}
        />
        <div className="flex-1 space-y-2">
          <div className="flex items-center gap-2">
            <span className="font-semibold text-sm">Câu #{q.question_id}</span>
            <StatusBadge status={q.status} />
            {!reviewed && (
              <button className="btn-ghost !p-1 text-xs ml-auto" onClick={onEdit} title="Sửa câu hỏi">
                <Pencil size={14} />
              </button>
            )}
          </div>
          <p className="whitespace-pre-wrap text-sm">{q.content}</p>
          {q.image_urls?.map((u, i) => (
            <img key={i} src={u} alt="" className="max-h-48 rounded" />
          ))}
          <div className="space-y-1">
            {q.options.map((o) => (
              <div
                key={o.key}
                className={`text-sm rounded px-2 py-1 ${o.is_correct ? 'bg-success/10 text-success font-medium' : 'bg-bg'}`}
              >
                <b>{o.key}.</b> {o.text} {o.is_correct && <Check size={13} className="inline -mt-0.5" />}
              </div>
            ))}
          </div>
          {q.explanation && <p className="text-xs text-textMuted">Giải thích: {q.explanation}</p>}
          <QuestionExtras q={q} onChanged={onChanged} />
        </div>
      </div>
    </div>
  )
}

export default function LecturerReviewDetailPage() {
  const { sessionId } = useParams()
  const navigate = useNavigate()
  const qc = useQueryClient()
  const [selected, setSelected] = useState<Set<number>>(new Set())
  const [rejectOpen, setRejectOpen] = useState(false)
  const [reason, setReason] = useState('')
  const [done, setDone] = useState<string | null>(null)
  const [editQ, setEditQ] = useState<ReviewQuestion | null>(null)

  const q = useQuery({
    queryKey: ['review-session', sessionId],
    queryFn: () => reviewApi.detail(sessionId!),
    enabled: !!sessionId,
  })

  const invalidate = () => qc.invalidateQueries({ queryKey: ['review-session', sessionId] })

  const approve = useMutation({
    mutationFn: (ids: number[]) => reviewApi.approve(ids),
    onSuccess: () => {
      setSelected(new Set())
      invalidate()
      setDone('Đã phê duyệt.')
    },
  })
  const reject = useMutation({
    mutationFn: ({ ids, reason }: { ids: number[]; reason: string }) => reviewApi.reject(ids, reason),
    onSuccess: () => {
      setSelected(new Set())
      setRejectOpen(false)
      setReason('')
      invalidate()
      setDone('Đã từ chối.')
    },
  })
  const complete = useMutation({
    mutationFn: () => reviewApi.completeReview(sessionId!),
    onSuccess: () => navigate('/lecturer/review'),
  })

  if (q.isPending) return <CardSkeleton />
  if (q.isError) return <ErrorBox error={q.error} onRetry={() => q.refetch()} />

  const items = q.data.items
  const pendingItems = items.filter((i) => !i.status || i.status === 'PENDING')
  const ids = [...selected]

  function toggle(id: number) {
    setSelected((s) => {
      const n = new Set(s)
      if (n.has(id)) n.delete(id)
      else n.add(id)
      return n
    })
  }

  return (
    <>
      <div className="flex items-center justify-between">
        <Link to="/lecturer/review" className="text-sm text-textMuted hover:text-primary inline-flex items-center gap-1"><ArrowLeft size={14} /> Danh sách chờ duyệt</Link>
        <button className="btn-primary" onClick={() => complete.mutate()} disabled={complete.isPending || pendingItems.length > 0}>
          {complete.isPending ? 'Đang chốt...' : 'Hoàn tất duyệt'}
        </button>
      </div>

      {done && <div className="card text-sm text-success">{done}</div>}
      {(approve.isError || reject.isError || complete.isError) && (
        <ErrorBox error={(approve.error ?? reject.error ?? complete.error) as Error} />
      )}
      {complete.isError === false && pendingItems.length === 0 && items.length > 0 && (
        <div className="card text-sm text-textMuted">Tất cả câu hỏi đã được xử lý — có thể chốt phiên.</div>
      )}

      {q.data.duplicate_warnings?.length > 0 && (
        <div className="card border-warning bg-warning/5 text-sm">
          <b className="flex items-center gap-1">
            <AlertTriangle size={15} className="text-warning" />
            Cảnh báo trùng lặp ({q.data.duplicate_warnings.length}):
          </b>
          <ul className="list-disc pl-5 mt-1">
            {q.data.duplicate_warnings.map((w, i) => (
              <li key={i}>
                Câu #{w.question_id} giống câu #{w.similar_question_id}
                {w.similarity_score != null && ` (${Math.round(w.similarity_score * 100)}%)`}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Thanh action nổi */}
      {ids.length > 0 && (
        <div className="card sticky top-16 z-10 flex items-center justify-between border-primary">
          <span className="text-sm font-semibold">Đã chọn {ids.length} câu</span>
          <div className="flex gap-2">
            <button className="btn-primary" disabled={approve.isPending} onClick={() => approve.mutate(ids)}>
              <Check size={15} className="mr-1" />Duyệt
            </button>
            <button className="btn-ghost text-danger" onClick={() => setRejectOpen(true)}>
              <X size={15} className="mr-1" />Từ chối
            </button>
          </div>
        </div>
      )}

      <div className="flex items-center justify-between text-sm text-textMuted">
        <span>{items.length} câu hỏi · {pendingItems.length} chờ xử lý</span>
        {pendingItems.length > 0 && (
          <button
            className="btn-ghost text-sm"
            onClick={() =>
              setSelected((s) =>
                s.size === pendingItems.length ? new Set() : new Set(pendingItems.map((p) => p.question_id)),
              )
            }
          >
            {selected.size === pendingItems.length ? 'Bỏ chọn tất cả' : 'Chọn tất cả'}
          </button>
        )}
      </div>

      {items.length === 0 && <EmptyState>Phiên này không có câu hỏi nào.</EmptyState>}
      {items.map((item) => (
        <QuestionReviewCard
          key={item.question_id}
          q={item}
          selected={selected.has(item.question_id)}
          onToggle={() => toggle(item.question_id)}
          onEdit={() => setEditQ(item)}
          onChanged={invalidate}
        />
      ))}

      {editQ && (
        <EditQuestionModal
          q={editQ}
          onClose={() => setEditQ(null)}
          onSaved={() => {
            setEditQ(null)
            invalidate()
            setDone('Đã lưu chỉnh sửa câu hỏi.')
          }}
        />
      )}

      <Modal open={rejectOpen} onClose={() => setRejectOpen(false)} title={`Từ chối ${ids.length} câu hỏi`}>
        <textarea
          className="input min-h-[80px]"
          placeholder="Lý do từ chối (bắt buộc)..."
          value={reason}
          onChange={(e) => setReason(e.target.value)}
        />
        <button
          className="btn-primary w-full !bg-danger"
          disabled={!reason.trim() || reject.isPending}
          onClick={() => reject.mutate({ ids, reason: reason.trim() })}
        >
          {reject.isPending ? 'Đang gửi...' : 'Xác nhận từ chối'}
        </button>
      </Modal>
    </>
  )
}
