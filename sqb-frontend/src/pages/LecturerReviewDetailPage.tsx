import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { practiceApi, reviewApi } from '@/api/endpoints'
import StarInput from '@/components/StarInput'
import DuplicateMatches from '@/components/DuplicateMatches'
import { useAuthStore } from '@/store/auth'
import { COMMENT_MAX, loadGrades, saveGrades, type Grade, type Grades } from '@/lib/grades'
import { toast } from '@/lib/toast'
import type { AiRefineResult, Difficulty, PracticeOption, PracticeQuestion, ReviewQuestion } from '@/api/types'
import { CardSkeleton, difficultyLabel, EmptyState, ErrorBox, Modal, resolveMediaUrl, StatusBadge, OptionImage } from '@/components/ui'
import { ArrowLeft, Award, Check, Pencil, Sparkles, X } from 'lucide-react'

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
        {changed && <span className="text-warningText"> · AI thay đổi</span>}
      </div>
      {changed && !!before && <div className="line-through text-danger/80 whitespace-pre-wrap">{before}</div>}
      <div className={`whitespace-pre-wrap ${changed ? 'text-success font-medium' : ''}`}>
        {after || <i className="text-textMuted">(trống)</i>}
      </div>
    </div>
  )
}

const DEFAULT_PROMPT = 'Kiểm tra và cải thiện câu hỏi: sửa lỗi diễn đạt, đáp án nhiễu và giải thích, giữ nguyên ý chính.'

// Panel AI gợi ý sửa cho từng câu hỏi (chỉ khi phiên chưa chốt)
function QuestionExtras({ q, onChanged }: { q: ReviewQuestion; onChanged: () => void }) {
  const [ai, setAi] = useState<AiRefineResult | null>(null)
  const [aiErr, setAiErr] = useState<string | null>(null)
  const [ack, setAck] = useState(false)
  const aiRefined = ai?.suggested_question ?? null
  const flagged = !!ai?.hallucination_audit?.is_hallucinated
  const setAiRefined = (_: null) => setAi(null)

  // AI: gợi ý chỉnh sửa câu hỏi -> xem diff trước -> áp dụng
  const refine = useMutation({
    mutationFn: () => reviewApi.aiRefine(q.question_id, DEFAULT_PROMPT),
    onSuccess: (d) => {
      setAiErr(d?.suggested_question ? null : 'AI không đưa ra gợi ý cho câu này.')
      setAck(false)
      setAi(d)
    },
    onError: (e: Error) => setAiErr(e.message),
  })
  const apply = useMutation({
    mutationFn: () => reviewApi.aiApply(q.question_id, ai!.edit_log_id, ack),
    onSuccess: () => {
      setAi(null)
      setAiErr(null)
      onChanged()
    },
    onError: (e: Error) => setAiErr(e.message),
  })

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
                <p className="text-xs text-warningText">AI trả về dữ liệu không đúng định dạng câu hỏi — không thể áp dụng.</p>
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
              {flagged && (
                <label className="flex items-start gap-2 text-xs text-warningText">
                  <input type="checkbox" className="mt-0.5" checked={ack} onChange={(e) => setAck(e.target.checked)} />
                  <span>
                    Hệ thống nghi AI đưa thông tin sai{ai?.hallucination_audit?.violations?.[0]?.detail ? `: ${ai.hallucination_audit.violations[0].detail}` : ''}. Tôi đã tự kiểm tra lại.
                  </span>
                </label>
              )}
              <div className="flex flex-wrap gap-2 pt-1">
                <button className="btn-ghost text-xs" onClick={() => setAiRefined(null)}>
                  Bỏ qua
                </button>
                <button className="btn-primary !py-1 text-xs" disabled={apply.isPending || (flagged && !ack)} onClick={() => apply.mutate()}>
                  {apply.isPending ? 'Đang áp dụng...' : 'Áp dụng gợi ý AI'}
                </button>
              </div>
            </div>
          )
        })()}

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
  const [difficulty, setDifficulty] = useState<Difficulty>(q.difficulty ?? 'UNCLASSIFIED')
  const [err, setErr] = useState<string | null>(null)

  const save = useMutation({
    mutationFn: () => {
      const body = {
        content: content.trim(),
        options: opts,
        difficulty,
        explanation: explanation.trim(),
      }
      return reviewApi.editQuestion(q.question_id, body as Partial<PracticeQuestion> & { difficulty: Difficulty })
    },
    onSuccess: onSaved,
    onError: (e: Error) => setErr(e.message),
  })

  return (
    <Modal open onClose={onClose} title={`Sửa câu #${q.question_id}`}>
      <div className="space-y-3">
        <div>
          <label className="label" htmlFor="lecturer-review-detail-page-1">Nội dung câu hỏi</label>
          <textarea id="lecturer-review-detail-page-1" className="input min-h-[80px]" value={content} onChange={(e) => setContent(e.target.value)} />
        </div>
        <div>
          <label className="label">Đáp án (chọn đáp án đúng)</label>
          <div className="space-y-2">
            {opts.map((o, i) => (
              <div key={o.key} className="flex flex-wrap items-center gap-2">
                <input
                  type="radio"
                  name="correct" aria-label={`${o.key} là đáp án đúng`}
                  className="accent-success"
                  checked={!!o.is_correct}
                  onChange={() => setOpts((s) => s.map((x, j) => ({ ...x, is_correct: j === i })))}
                />
                <span className="font-semibold text-sm w-4">{o.key}.</span>
                <input
                  className="input !py-1.5 text-sm flex-1 min-w-0" aria-label={`Phương án ${o.key}`}
                  value={o.text ?? ''}
                  onChange={(e) => setOpts((s) => s.map((x, j) => (j === i ? { ...x, text: e.target.value } : x)))}
                />
                {o.media_url && <div className="w-full pl-12"><OptionImage option={o} /></div>}
              </div>
            ))}
          </div>
        </div>
        <div>
          <label className="label" htmlFor="lecturer-review-detail-page-2">Giải thích</label>
          <textarea id="lecturer-review-detail-page-2"
            className="input min-h-[60px]"
            value={explanation}
            onChange={(e) => setExplanation(e.target.value)}
          />
        </div>
        <label className="block">
          <span className="label">Độ khó</span>
          <select className="input" value={difficulty} onChange={(e) => setDifficulty(e.target.value as Difficulty)}>
            {(['UNCLASSIFIED', 'EASY', 'MEDIUM', 'HARD'] as const).map((d) => <option key={d} value={d}>{difficultyLabel(d)}</option>)}
          </select>
        </label>
        {err && <p className="error-text">{err}</p>}
        <div className="flex justify-end gap-2">
          <button className="btn-ghost" onClick={onClose}>
            Huỷ
          </button>
          <button className="btn-primary" disabled={!content.trim() || opts.some((o) => !o.text?.trim() && !o.media_url) || !opts.some((o) => o.is_correct) || save.isPending} onClick={() => save.mutate()}>
            {save.isPending ? 'Đang lưu...' : 'Lưu thay đổi'}
          </button>
        </div>
      </div>
    </Modal>
  )
}

function RetryDuplicate({ id, onDone }: { id: number; onDone: () => void }) {
  const retry = useMutation({
    mutationFn: () => reviewApi.retryDuplicateCheck(id),
    onSuccess: () => {
      toast('Đã đưa câu hỏi vào hàng chờ dò trùng', 'success')
      onDone()
    },
    onError: (e: Error) => toast(e.message, 'error'),
  })
  return (
    <button className="btn-ghost text-xs" disabled={retry.isPending} onClick={() => retry.mutate()}>
      Dò trùng bị lỗi. Dò lại
    </button>
  )
}

function QuestionReviewCard({
  q, selected, locked, busy, grade, onToggle, onEdit, onChanged, onGrade, onSendGrade, onApprove, onReject,
}: {
  q: ReviewQuestion
  selected: boolean
  locked: boolean
  busy: boolean
  grade?: Grade
  onToggle: () => void
  onEdit: () => void
  onChanged: () => void
  onGrade: (g: Grade) => void
  onSendGrade: () => void
  onApprove: () => void
  onReject: () => void
}) {
  const rejected = q.status === 'REJECTED'
  return (
    <div className="card space-y-2">
      <div className="flex items-start gap-3">
        {!locked && (
          <input type="checkbox" className="mt-1 w-4 h-4 accent-primary" aria-label={`Chọn câu ${q.question_id}`} checked={selected} onChange={onToggle} />
        )}
        <div className="flex-1 min-w-0 space-y-2">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-semibold text-sm">Câu #{q.question_id}</span>
            <StatusBadge status={q.status} />
            <span className="text-xs text-textMuted">{[difficultyLabel(q.difficulty ?? 'UNCLASSIFIED'), q.topic_name].filter(Boolean).join(' · ')}</span>
            {!locked && (
              <button className="btn-ghost !p-0 w-8 h-8 inline-flex items-center justify-center ml-auto" onClick={onEdit} title="Sửa câu hỏi" aria-label={`Sửa câu ${q.question_id}`}>
                <Pencil size={14} />
              </button>
            )}
          </div>
          <p className="whitespace-pre-wrap text-sm [overflow-wrap:anywhere]">{q.content}</p>
          {q.image_urls?.map((u, i) => (
            <img key={i} src={resolveMediaUrl(u) ?? ''} alt="" className="max-h-48 rounded" />
          ))}
          <div className="space-y-1">
            {q.options.map((o) => (
              <div
                key={o.key}
                className={`text-sm rounded px-2 py-1 ${o.is_correct ? 'bg-success/10 text-success font-medium' : 'bg-bg'}`}
              >
                <b>{o.key}.</b> {o.text} {o.is_correct && <span className="ml-1 text-[11px] font-semibold uppercase">· Đáp án</span>}
                <OptionImage option={o} />
              </div>
            ))}
          </div>
          {q.explanation && <p className="text-xs text-textMuted">Giải thích: {q.explanation}</p>}
          {rejected && q.rejection_reason && <p className="text-xs text-danger">Lý do từ chối: {q.rejection_reason}</p>}
          {q.quality_warning && <p className="text-xs text-warningText">{q.quality_warning}</p>}
          {q.can_retry_duplicate_check && <RetryDuplicate id={q.question_id} onDone={onChanged} />}
          {!locked && <QuestionExtras q={q} onChanged={onChanged} />}

          {!rejected && (
            <div className="border-t border-border pt-2 space-y-2">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <span className="text-sm font-semibold">Chấm điểm</span>
                <StarInput label={`Chấm điểm câu ${q.question_id}`} value={grade?.stars ?? 0} disabled={busy} onChange={(stars) => onGrade({ stars, comment: grade?.comment ?? '' })} />
              </div>
              {!!grade?.stars && (
                <input
                  className="input text-sm" aria-label={`Nhận xét câu ${q.question_id}`} placeholder="Nhận xét cho sinh viên (tuỳ chọn)" maxLength={COMMENT_MAX}
                  value={grade.comment} disabled={busy} onChange={(e) => onGrade({ ...grade, comment: e.target.value })}
                />
              )}
              {locked && !!grade?.stars && (
                <button className="btn-primary" disabled={busy} onClick={onSendGrade}>{busy ? 'Đang gửi...' : 'Gửi điểm'}</button>
              )}
            </div>
          )}
          {!locked && (
            <div className="flex flex-wrap gap-2 pt-1">
              <button className={q.status === 'APPROVED' ? 'btn-ghost' : 'btn-primary'} disabled={busy || q.status === 'APPROVED'} onClick={onApprove}>
                <Check size={15} className="mr-1" />{q.status === 'APPROVED' ? 'Đã chọn vào ngân hàng' : 'Đưa vào ngân hàng đề'}
              </button>
              <button className="btn-ghost text-danger" disabled={busy || rejected} onClick={onReject}>
                <X size={15} className="mr-1" />{rejected ? 'Đã từ chối' : 'Từ chối'}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

export default function LecturerReviewDetailPage() {
  const { sessionId } = useParams()
  const myId = useAuthStore((s) => s.user?.user_id ?? 0)
  const qc = useQueryClient()
  const [selected, setSelected] = useState<Set<number>>(new Set())
  const [grades, setGrades] = useState<Grades>(() => loadGrades(sessionId!, myId))
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [rejectIds, setRejectIds] = useState<number[]>([])
  const [reason, setReason] = useState('')
  const [done, setDone] = useState<string | null>(null)
  const [matchFor, setMatchFor] = useState<number | null>(null)
  const [editQ, setEditQ] = useState<ReviewQuestion | null>(null)

  const q = useQuery({
    queryKey: ['review-session', sessionId],
    queryFn: () => reviewApi.detail(sessionId!),
    enabled: !!sessionId,
  })

  useEffect(() => {
    if (sessionId) saveGrades(sessionId, myId, grades)
  }, [grades, sessionId, myId])
  const setGrade = (id: number, g: Grade) => setGrades((all) => ({ ...all, [id]: g }))

  // Gửi điểm từng câu; câu nào gửi được thì bỏ khỏi nháp, câu lỗi giữ lại để gửi lại
  const send = useMutation({
    mutationFn: async (ids: number[]) => {
      const failed: string[] = []
      for (const id of ids) {
        const g = grades[id]
        if (!g?.stars) continue
        try {
          await practiceApi.rate(id, g.stars - 1, g.comment.trim() || undefined)
          setGrades(({ [id]: _sent, ...rest }) => rest)
        } catch (e) {
          failed.push(`Câu #${id}: ${(e as Error).message}`)
        }
      }
      return { ok: ids.length - failed.length, failed }
    },
    onSuccess: ({ ok, failed }) => {
      if (ok) toast(`Đã gửi điểm ${ok} câu`, 'success')
      if (failed.length) toast(`Chưa gửi được điểm. ${failed.join('; ')}`, 'error')
    },
  })

  // Mỗi thao tác mới xoá thông báo cũ của các thao tác trước
  const clearMessages = () => {
    setDone(null)
    approve.reset()
    reject.reset()
    complete.reset()
  }
  const closeReject = () => {
    setRejectIds([])
    setReason('')
    reject.reset()
  }

  const invalidate = () => qc.invalidateQueries({ queryKey: ['review-session', sessionId] })

  const approve = useMutation({
    mutationFn: (ids: number[]) => reviewApi.approve(ids),
    onSuccess: () => {
      setSelected(new Set())
      invalidate()
      setDone('Đã phê duyệt.')
    },
    onError: () => invalidate(),
  })
  const reject = useMutation({
    mutationFn: ({ ids, reason }: { ids: number[]; reason: string }) => reviewApi.reject(ids, reason),
    onSuccess: () => {
      setSelected(new Set())
      closeReject()
      invalidate()
      setDone('Đã từ chối.')
    },
    onError: () => invalidate(),
  })
  const complete = useMutation({
    mutationFn: () => reviewApi.completeReview(sessionId!),
    onSuccess: async () => {
      setConfirmOpen(false)
      setSelected(new Set())
      qc.invalidateQueries({ queryKey: ['pending-sessions'] })
      qc.invalidateQueries({ queryKey: ['practice-catalog'] })
      qc.invalidateQueries({ queryKey: ['subject-points'] })
      await invalidate()
      const ids = approvedItems.map((i) => i.question_id).filter((id) => grades[id]?.stars)
      if (ids.length) send.mutate(ids)
      setDone(null)
    },
    onError: () => setConfirmOpen(false),
  })

  const items = q.data?.items ?? []
  const pendingItems = items.filter((i) => !i.status || i.status === 'PENDING')
  const approvedItems = items.filter((i) => i.status === 'APPROVED')
  const locked = q.data?.session_status === 'RESOLVED'
  const busy = approve.isPending || reject.isPending || complete.isPending || send.isPending

  if (q.isPending) return <CardSkeleton />
  if (q.isError) return <ErrorBox error={q.error} onRetry={() => q.refetch()} />

  const gradedCount = approvedItems.filter((i) => grades[i.question_id]?.stars).length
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
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="sr-only">Duyệt phiên câu hỏi</h1>
        <Link to="/lecturer/review" className="text-sm text-textMuted hover:text-primary inline-flex items-center gap-1"><ArrowLeft size={14} /> Danh sách chờ duyệt</Link>
        {!locked && (
          <button className="btn-primary" onClick={() => { clearMessages(); setConfirmOpen(true) }} disabled={busy || items.length === 0 || pendingItems.length > 0}>
            Hoàn tất duyệt
          </button>
        )}
      </div>

      {done && <div className="card text-sm text-success">{done}</div>}
      {(approve.isError || complete.isError) && (
        <ErrorBox error={(approve.error ?? complete.error) as Error} />
      )}
      {locked && (
        <div className="card text-sm flex gap-3">
          <Award size={20} className="text-primary shrink-0" />
          <p>
            Phiên đã chốt: {approvedItems.length}/{items.length} câu vào ngân hàng đề.{approvedItems.length > 0 && ' Hệ thống cộng điểm thưởng cho tác giả.'}{' '}
            <Link to="/lecturer/rewards" className="text-primary hover:underline">Xem điểm và gửi lời khen</Link>
          </p>
        </div>
      )}
      {!locked && pendingItems.length === 0 && items.length > 0 && (
        <div className="card text-sm text-textMuted">Đã xử lý hết câu hỏi. Bạn có thể chốt phiên, hoặc đổi quyết định trước khi chốt.</div>
      )}

      {q.data.duplicate_warnings?.length > 0 && (
        <div className="card border-warning bg-warning/5 text-sm">
          <b>Cảnh báo trùng lặp ({q.data.duplicate_warnings.length}):</b>
          <ul className="list-disc pl-5 mt-1">
            {q.data.duplicate_warnings.map((w, i) => (
              <li key={i}>
                Câu #{w.question_id} giống câu #{w.similar_question_id}
                {w.similarity_score != null && ` (${Math.round(w.similarity_score * 100)}%)`}{' '}
                <button className="text-primary hover:underline py-1" onClick={() => setMatchFor(w.question_id)}>So sánh</button>
              </li>
            ))}
          </ul>
        </div>
      )}

      <DuplicateMatches sessionId={Number(sessionId)} questionId={matchFor} onClose={() => setMatchFor(null)} />

      {/* Thanh action nổi */}
      {!locked && ids.length > 0 && (
        <div className="card sticky top-16 z-10 flex flex-wrap gap-2 items-center justify-between border-primary">
          <span className="text-sm font-semibold">Đã chọn {ids.length} câu</span>
          <div className="flex gap-2">
            <button className="btn-primary" disabled={approve.isPending} onClick={() => { clearMessages(); approve.mutate(ids) }}>
              <Check size={15} className="mr-1" />Duyệt
            </button>
            <button className="btn-ghost text-danger" onClick={() => { clearMessages(); setRejectIds(ids) }}>
              <X size={15} className="mr-1" />Từ chối
            </button>
          </div>
        </div>
      )}

      <div className="flex items-center justify-between text-sm text-textMuted">
        <span>{items.length} câu hỏi · {pendingItems.length} chờ xử lý</span>
        {!locked && pendingItems.length > 0 && (
          <button
            className="btn-ghost text-sm"
            onClick={() =>
              setSelected((s) =>
                pendingItems.every((p) => s.has(p.question_id)) ? new Set() : new Set(pendingItems.map((p) => p.question_id)),
              )
            }
          >
            {pendingItems.every((p) => selected.has(p.question_id)) ? 'Bỏ chọn tất cả' : 'Chọn tất cả'}
          </button>
        )}
      </div>

      {items.length === 0 && <EmptyState>Phiên này không có câu hỏi nào.</EmptyState>}
      {items.map((item) => (
        <QuestionReviewCard
          key={item.question_id}
          q={item}
          selected={selected.has(item.question_id)}
          locked={locked}
          busy={busy}
          grade={grades[item.question_id]}
          onGrade={(g) => setGrade(item.question_id, g)}
          onSendGrade={() => send.mutate([item.question_id])}
          onApprove={() => { clearMessages(); approve.mutate([item.question_id]) }}
          onReject={() => { clearMessages(); setRejectIds([item.question_id]) }}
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

      <Modal open={confirmOpen} onClose={() => setConfirmOpen(false)} title="Chốt phiên duyệt?">
        <ul className="text-sm space-y-1">
          <li><b>{approvedItems.length}</b> câu vào ngân hàng đề{approvedItems.length > 0 && ', tác giả được cộng điểm thưởng'}.</li>
          <li><b>{items.length - approvedItems.length}</b> câu bị từ chối.</li>
          {approvedItems.length > 0 && <li><b>{gradedCount}</b>/{approvedItems.length} câu được duyệt đã chấm sao, điểm sẽ gửi ngay sau khi chốt.</li>}
        </ul>
        <p className="text-sm text-textMuted">Sau khi chốt không thể đổi quyết định.</p>
        <div className="flex justify-end gap-2">
          <button className="btn-ghost" onClick={() => setConfirmOpen(false)}>Xem lại</button>
          <button className="btn-primary" disabled={complete.isPending} onClick={() => complete.mutate()}>{complete.isPending ? 'Đang chốt...' : approvedItems.length > 0 ? 'Chốt và thưởng điểm' : 'Chốt phiên'}</button>
        </div>
      </Modal>

      <Modal open={rejectIds.length > 0} onClose={closeReject} title={`Từ chối ${rejectIds.length} câu hỏi`}>
        <textarea
          className="input min-h-[80px]"
          placeholder="Lý do từ chối (bắt buộc)..." aria-label="Lý do từ chối"
          maxLength={1000}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
        />
        {reject.isError && <p className="error-text" role="alert">{(reject.error as Error).message}</p>}
        <button
          className="btn-primary w-full !bg-dangerSolid"
          disabled={!reason.trim() || reject.isPending}
          onClick={() => reject.mutate({ ids: rejectIds, reason: reason.trim() })}
        >
          {reject.isPending ? 'Đang gửi...' : 'Xác nhận từ chối'}
        </button>
      </Modal>
    </>
  )
}
