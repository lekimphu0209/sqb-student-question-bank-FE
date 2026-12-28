import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, GraduationCap, MessageCircle, Pencil, ThumbsUp, Trash2 } from 'lucide-react'
import { reactApi, submissionApi } from '@/api/endpoints'
import CommentThread from '@/components/CommentThread'
import { EmptyState, ErrorBox, Modal, OptionImage, resolveMediaUrl, Spinner, StatusBadge, timeAgo } from '@/components/ui'
import { toast } from '@/lib/toast'
import type { UpdateQuestion } from '@/api/types'

// Mã lý do từ chối của backend, dùng khi giảng viên không ghi chú thêm
const REJECTION_LABELS: Record<string, string> = {
  DUPLICATE: 'Trùng với câu đã có',
  INCORRECT_ANSWER: 'Đáp án chưa đúng',
  AMBIGUOUS_OR_INCOMPLETE: 'Đề bài mơ hồ hoặc thiếu dữ kiện',
  OUT_OF_SCOPE: 'Ngoài phạm vi môn học',
  LOW_QUALITY: 'Chất lượng chưa đạt',
  ERROR_REPORT_CONFIRMED: 'Câu bị báo lỗi và đã xác nhận',
  AUTO_REJECTED_ON_COMPLETION: 'Chưa được chọn khi giảng viên chốt phiên',
}

const EDIT_KEYS = ['A', 'B', 'C', 'D', 'E', 'F']

function emptyEditQ(): UpdateQuestion {
  return {
    content: '',
    options: ['A', 'B', 'C', 'D'].map((key) => ({ key, text: '', is_correct: key === 'A' })),
    explanation: '',
    source: 'HOMO_SAPIENS',
    confidence: 2,
  }
}

// Chi tiết phiên đề xuất của chính sinh viên: xem câu hỏi đã nộp + rút phiên
export default function SubmissionDetailPage() {
  const { sessionId = '' } = useParams()
  const navigate = useNavigate()
  const qc = useQueryClient()
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [editOpen, setEditOpen] = useState(false)
  const [editTitle, setEditTitle] = useState('')
  const [editContent, setEditContent] = useState('')
  const [editSource, setEditSource] = useState('')
  const [liked, setLiked] = useState(false)
  const [likeCount, setLikeCount] = useState<number | null>(null)
  const [commentsOpen, setCommentsOpen] = useState(false)
  const [editQs, setEditQs] = useState<UpdateQuestion[]>([])
  const [editErr, setEditErr] = useState<string | null>(null)

  const q = useQuery({ queryKey: ['submission', sessionId], queryFn: () => submissionApi.detail(sessionId) })

  // Like/unlike phiên (POST /react target SESSION)
  const like = useMutation({
    mutationFn: () => reactApi.toggle('SESSION', Number(sessionId), 'LIKE'),
    onMutate: () => {
      setLiked(!liked)
      setLikeCount((c) => (c ?? q.data?.react_count ?? 0) + (liked ? -1 : 1))
    },
    // API chi tiết không cho biết mình đã thích từ trước hay chưa, nên lấy theo kết quả thật
    onSuccess: (d) => {
      if (!d) return
      setLiked(!!d.my_reaction)
      setLikeCount(d.total_count)
    },
    onError: () => {
      setLiked(liked)
      setLikeCount((c) => (c ?? 0) + (liked ? 1 : -1))
    },
  })
  // Sửa/rút hỏng thường do giảng viên vừa mở phiên: tải lại để thấy trạng thái mới
  function refreshAfterError(e: Error) {
    toast(e.message, 'error')
    qc.invalidateQueries({ queryKey: ['submission', sessionId] })
    qc.invalidateQueries({ queryKey: ['my-submissions'] })
  }

  // Sửa phiên đề xuất của mình (PUT /sessions/my-submissions/{id})
  const update = useMutation({
    mutationFn: () =>
      submissionApi.update(sessionId, {
        title: editTitle.trim(),
        content: editContent.trim(),
        source_url: editSource.trim() || undefined,
        // questions[] = thay thế toàn bộ danh sách (question_id có = sửa, không có = thêm; min 3)
        questions: editQs.map((x) => ({
          question_id: x.question_id,
          content: x.content.trim(),
          media_urls: x.media_urls,
          options: x.options
            .filter((o) => o.text.trim() || o.media_url)
            // Gửi lại ảnh của phương án, nếu không backend thay cả danh sách và ảnh bị mất
            .map((o, oi) => ({ key: EDIT_KEYS[oi], text: o.text.trim(), is_correct: o.is_correct, media_id: o.media_id ?? undefined, media_url: o.media_url ?? undefined })),
          // Câu đã có: gửi chuỗi rỗng để xoá được lời giải thích cũ
          explanation: x.explanation?.trim() || (x.question_id ? '' : undefined),
          source: x.source,
          confidence: x.confidence,
        })),
      }),
    onSuccess: () => {
      setEditOpen(false)
      qc.invalidateQueries({ queryKey: ['submission', sessionId] })
      qc.invalidateQueries({ queryKey: ['my-submissions'] })
      toast('Đã cập nhật phiên đề xuất', 'success')
    },
    onError: refreshAfterError,
  })

  const withdraw = useMutation({
    mutationFn: () => submissionApi.remove(sessionId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['my-submissions'] })
      toast('Đã rút phiên đề xuất', 'success')
      navigate('/questions/my-submissions')
    },
    onError: refreshAfterError,
  })

  if (q.isPending) return <Spinner />
  if (q.isError) return <ErrorBox error={q.error} onRetry={() => q.refetch()} />
  const s = q.data
  // Có tên giảng viên chưa có nghĩa là đã duyệt: backend ghi tên ngay khi giảng viên bắt đầu xem
  const resolved = s.status === 'RESOLVED'
  // Backend chỉ cho sửa/rút khi phiên còn chờ duyệt
  const editable = !s.status || s.status === 'PENDING'

  function openEdit() {
    setEditTitle(s.title ?? '')
    setEditContent(s.content ?? '')
    setEditSource(s.source_url ?? '')
    setEditQs(
      (s.questions ?? []).map((x) => ({
        question_id: x.question_id,
        content: x.content,
        media_urls: x.image_urls?.length ? x.image_urls : undefined,
        options: x.options.map((o) => ({ key: o.key, text: o.text ?? '', is_correct: !!o.is_correct, media_id: o.media_id, media_url: o.media_url })),
        explanation: x.explanation ?? '',
        source: x.source ?? 'HOMO_SAPIENS',
        confidence: x.confidence_score ?? 2,
      })),
    )
    setEditErr(null)
    setEditOpen(true)
  }

  function patchQ(i: number, patch: Partial<UpdateQuestion>) {
    setEditQs((qs) => qs.map((x, idx) => (idx === i ? { ...x, ...patch } : x)))
  }

  function submitEdit() {
    if (editQs.length < 3) return setEditErr('Phiên cần ít nhất 3 câu hỏi.')
    for (const [i, qu] of editQs.entries()) {
      if (!qu.content.trim()) return setEditErr(`Câu ${i + 1}: thiếu nội dung.`)
      const filled = qu.options.filter((o) => o.text.trim() || o.media_url)
      if (filled.length < 2) return setEditErr(`Câu ${i + 1}: cần ít nhất 2 phương án.`)
      if (!filled.some((o) => o.is_correct)) return setEditErr(`Câu ${i + 1}: chưa chọn đáp án đúng.`)
    }
    setEditErr(null)
    update.mutate()
  }

  return (
    <>
      <Link
        to="/questions/my-submissions"
        className="text-sm text-textMuted hover:text-primary inline-flex items-center gap-1"
      >
        <ArrowLeft size={14} /> Phiên của tôi
      </Link>

      <div className="card space-y-3">
        {/* Header: tiêu đề + badge trạng thái; mã session máy sinh không hiển thị (noise) */}
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
          <div className="space-y-1.5 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="page-title">{s.title || `Phiên #${s.session_id}`}</h1>
              {/* Badge text-only — icon trong badge là trang trí thuần, không tương tác được */}
              <StatusBadge status={s.status ?? 'PENDING'} />
            </div>
            <div className="flex items-center gap-1.5 text-sm text-textMuted flex-wrap">
              <span className="rounded bg-secondaryBtn px-1.5 py-0.5 text-xs font-semibold text-text">{s.subject_code}</span>
              <span className="font-medium text-text">{s.subject_name}</span>
              <span>· {timeAgo(s.created_at)}</span>
            </div>
          </div>
          {/* Nút có nhãn chữ — rõ hành động hơn icon-only, vẫn giữ icon vì nằm trong button tương tác */}
          {editable && <div className="flex gap-2 shrink-0">
            <button className="btn-ghost !py-1.5 !px-3 text-sm inline-flex items-center gap-1.5" onClick={openEdit}>
              <Pencil size={14} /> Sửa
            </button>
            <button className="btn-ghost !py-1.5 !px-3 text-sm text-danger inline-flex items-center gap-1.5" onClick={() => setConfirmOpen(true)}>
              <Trash2 size={14} /> Rút phiên
            </button>
          </div>}
        </div>

        {s.content && <p className="text-[15px] whitespace-pre-wrap leading-relaxed">{s.content}</p>}

        {s.reviewed_by_lecturer && (
          <div className={`rounded-lg px-3 py-2 text-sm font-medium ${resolved ? 'bg-success/10 text-success' : 'bg-bg text-textMuted'}`}>
            {resolved ? 'Đã duyệt bởi' : 'Đang được duyệt bởi'} <span className="font-semibold">{s.reviewed_by_lecturer}</span>
            {s.reviewed_at ? ` · ${timeAgo(s.reviewed_at)}` : ''}
          </div>
        )}

        {resolved && s.questions?.some((x) => !x.status || x.status === 'APPROVED') && (
          <Link
            to={`/sessions/${s.session_id}/practice`}
            className="btn-primary !py-2.5 text-[15px] flex items-center justify-center gap-2"
          >
            <GraduationCap size={17} /> Luyện tập phiên này
          </Link>
        )}

        {/* Action bar: chỉ phần tử tương tác — số câu hỏi chuyển xuống tiêu đề section,
            bỏ khối ListChecks không click được */}
        <div className="border-t border-border pt-1 flex items-center">
          <button
            className={`flex-1 flex items-center justify-center gap-1.5 h-9 rounded-md text-sm font-semibold transition-colors hover:bg-hoverBg ${liked ? 'text-like' : 'text-textMuted'}`}
            onClick={() => like.mutate()}
          >
            <ThumbsUp size={16} className={liked ? 'fill-current' : ''} />
            Thích{(likeCount ?? s.react_count) > 0 ? ` (${likeCount ?? s.react_count})` : ''}
          </button>
          <button
            className={`flex-1 flex items-center justify-center gap-1.5 h-9 rounded-md text-sm font-semibold transition-colors hover:bg-hoverBg ${commentsOpen ? 'text-primary' : 'text-textMuted'}`}
            onClick={() => setCommentsOpen((v) => !v)}
          >
            <MessageCircle size={16} />
            Bình luận{s.comment_count > 0 ? ` (${s.comment_count})` : ''}
          </button>
        </div>
        {commentsOpen && <CommentThread targetType="SESSION" targetId={s.session_id} />}
      </div>

      <h2 className="font-semibold">Câu hỏi đã nộp ({s.questions?.length ?? 0})</h2>
      {(!s.questions || s.questions.length === 0) && <EmptyState>Phiên không có câu hỏi nào.</EmptyState>}
      {s.questions?.map((question, i) => (
        <div key={question.question_id} className="card space-y-3">
          {/* Số thứ tự trong chip tròn + nội dung câu hỏi */}
          <div className="flex items-start gap-2.5">
            <span className="w-7 h-7 rounded-full bg-primary/10 text-primary text-sm font-bold flex items-center justify-center shrink-0 mt-0.5">
              {i + 1}
            </span>
            <div className="font-medium text-[15px] leading-relaxed min-w-0">{question.content}</div>
          </div>
          {question.image_urls?.map((u, j) => (
            <img key={j} src={resolveMediaUrl(u) ?? ''} alt="" className="max-h-48 rounded-lg border border-border" />
          ))}
          {/* Phương án: đáp án đúng nổi bật xanh + dấu check, chữ cái trong chip tròn */}
          <div className="grid sm:grid-cols-2 gap-1.5">
            {question.options?.map((o) => (
              <div
                key={o.key}
                className={`flex items-center gap-2 text-sm rounded-lg border px-2.5 py-2 ${
                  o.is_correct ? 'border-success/50 bg-success/10' : 'border-border'
                }`}
              >
                <span
                  className={`w-6 h-6 rounded-full text-xs font-bold flex items-center justify-center shrink-0 ${
                    o.is_correct ? 'bg-successSolid text-white' : 'bg-secondaryBtn text-textMuted'
                  }`}
                >
                  {o.key}
                </span>
                <span className="min-w-0">{o.text}<OptionImage option={o} /></span>
                {o.is_correct && <span className="ml-auto shrink-0 text-[11px] font-semibold text-success">Đáp án</span>}
              </div>
            ))}
          </div>
          {question.explanation && (
            <div className="rounded-lg bg-primary/5 border border-primary/15 px-3 py-2 text-sm space-y-0.5">
              <div className="text-xs font-semibold text-primary">Giải thích</div>
              <div className="leading-relaxed">{question.explanation}</div>
            </div>
          )}
          <div className="flex items-center gap-2">
            {question.source === 'LLM' ? (
              <span className="rounded-full bg-violet-500/10 text-violet-700 dark:text-violet-300 px-2 py-0.5 text-xs font-semibold">AI tạo</span>
            ) : (
              <span className="rounded-full bg-secondaryBtn text-textMuted px-2 py-0.5 text-xs font-semibold">Người dùng</span>
            )}
            <StatusBadge status={question.status} />
          </div>
          {question.status === 'REJECTED' && (
            <p className="text-sm text-danger">
              Lý do từ chối: {question.rejection_reason || REJECTION_LABELS[question.rejection_code ?? ''] || 'Giảng viên không ghi lý do'}
            </p>
          )}
        </div>
      ))}

      <Modal open={editOpen} onClose={() => setEditOpen(false)} title="Sửa phiên đề xuất">
        <div className="space-y-3">
          <div>
            <label className="text-xs text-textMuted">Tiêu đề</label>
            <input className="input" value={editTitle} onChange={(e) => setEditTitle(e.target.value)} />
          </div>
          <div>
            <label className="text-xs text-textMuted">Mô tả nội dung</label>
            <textarea className="input min-h-[90px] resize-y" value={editContent} onChange={(e) => setEditContent(e.target.value)} />
          </div>
          <div>
            <label className="text-xs text-textMuted">Link tài liệu nguồn</label>
            <input className="input" placeholder="https://..." value={editSource} onChange={(e) => setEditSource(e.target.value)} />
          </div>
          <div className="space-y-2 border-t border-border pt-2">
            <div className="flex items-center justify-between">
              <label className="text-xs text-textMuted">Câu hỏi ({editQs.length} — tối thiểu 3)</label>
              <button className="btn-ghost !py-0.5 !px-2 text-xs" onClick={() => setEditQs((qs) => [...qs, emptyEditQ()])}>
                + Thêm câu
              </button>
            </div>
            {editQs.map((qu, qi) => (
              <div key={qi} className="rounded border border-border p-2 space-y-1.5">
                <div className="flex items-center gap-1">
                  <span className="text-xs font-semibold">Câu {qi + 1}</span>
                  {editQs.length > 3 && (
                    <button
                      className="ml-auto text-xs text-danger"
                      onClick={() => setEditQs((qs) => qs.filter((_, idx) => idx !== qi))}
                    >
                      Xoá câu
                    </button>
                  )}
                </div>
                <textarea
                  className="input min-h-[60px] resize-y text-sm"
                  value={qu.content}
                  onChange={(e) => patchQ(qi, { content: e.target.value })}
                  placeholder="Nội dung câu hỏi"
                />
                {qu.options.map((o, oi) => (
                  <div key={oi} className="flex flex-wrap items-center gap-2">
                    <input
                      type="radio"
                      name={`edit-correct-${qi}`}
                      checked={o.is_correct}
                      onChange={() => patchQ(qi, { options: qu.options.map((x, xi) => ({ ...x, is_correct: xi === oi })) })}
                      title="Đáp án đúng"
                    />
                    <input
                      className="input !py-1 text-sm flex-1 min-w-0"
                      placeholder={`Phương án ${EDIT_KEYS[oi]}`}
                      value={o.text}
                      onChange={(e) =>
                        patchQ(qi, { options: qu.options.map((x, xi) => (xi === oi ? { ...x, text: e.target.value } : x)) })
                      }
                    />
                    {qu.options.length > 2 && (
                      <button
                        className="text-xs text-danger shrink-0"
                        onClick={() => patchQ(qi, { options: qu.options.filter((_, xi) => xi !== oi) })}
                      >
                        Xoá
                      </button>
                    )}
                    {o.media_url && <div className="w-full pl-6"><OptionImage option={o} /></div>}
                  </div>
                ))}
                {qu.options.length < EDIT_KEYS.length && (
                  <button
                    className="text-xs text-primary"
                    onClick={() =>
                      patchQ(qi, { options: [...qu.options, { key: EDIT_KEYS[qu.options.length], text: '', is_correct: false }] })
                    }
                  >
                    + Thêm phương án
                  </button>
                )}
                <input
                  className="input !py-1 text-sm"
                  placeholder="Giải thích (tuỳ chọn)"
                  value={qu.explanation ?? ''}
                  onChange={(e) => patchQ(qi, { explanation: e.target.value })}
                />
                <div className="flex items-center gap-3 text-xs">
                  <label className="flex items-center gap-1">
                    Nguồn
                    <select
                      className="input !py-0.5 !px-1.5 text-xs"
                      value={qu.source ?? 'HOMO_SAPIENS'}
                      onChange={(e) => patchQ(qi, { source: e.target.value as UpdateQuestion['source'] })}
                    >
                      <option value="HOMO_SAPIENS">Người dùng</option>
                      <option value="LLM">AI</option>
                    </select>
                  </label>
                  <label className="flex items-center gap-1">
                    Độ tự tin
                    <select
                      className="input !py-0.5 !px-1.5 text-xs"
                      value={qu.confidence ?? 2}
                      onChange={(e) => patchQ(qi, { confidence: Number(e.target.value) })}
                    >
                      {[...new Set([0, 1, 2, 3, 4, qu.confidence ?? 2])].sort((a, b) => a - b).map((v) => (
                        <option key={v} value={v}>
                          {v}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
              </div>
            ))}
          </div>
          {editErr && <p className="error-text">{editErr}</p>}
          {update.isError && <p className="error-text">{(update.error as Error).message}</p>}
          <div className="flex justify-end gap-2">
            <button className="btn-ghost" onClick={() => setEditOpen(false)}>Huỷ</button>
            <button className="btn-primary" disabled={update.isPending || !editTitle.trim()} onClick={submitEdit}>
              {update.isPending ? 'Đang lưu...' : 'Lưu'}
            </button>
          </div>
        </div>
      </Modal>

      <Modal open={confirmOpen} onClose={() => setConfirmOpen(false)} title="Rút phiên đề xuất?">
        <p className="text-sm text-textMuted">
          Phiên #{s.session_id} và toàn bộ câu hỏi trong phiên sẽ bị xoá. Hành động này không thể hoàn tác.
        </p>
        <div className="mt-4 flex justify-end gap-2">
          <button className="btn-ghost" onClick={() => setConfirmOpen(false)}>
            Huỷ
          </button>
          <button className="btn-ghost text-danger" disabled={withdraw.isPending} onClick={() => withdraw.mutate()}>
            {withdraw.isPending ? 'Đang rút...' : 'Rút phiên'}
          </button>
        </div>
      </Modal>
    </>
  )
}
