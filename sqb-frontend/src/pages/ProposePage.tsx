import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useMutation, useQuery } from '@tanstack/react-query'
import { enrolledApi, sessionApi, subjectApi } from '@/api/endpoints'
import type { ProposeQuestion } from '@/api/types'
import { ErrorBox, Spinner } from '@/components/ui'
import { toast } from '@/lib/toast'

const KEYS = ['A', 'B', 'C', 'D']

function emptyQuestion(): ProposeQuestion {
  return {
    content: '',
    options: KEYS.map((key) => ({ key, text: '', is_correct: key === 'A' })),
    explanation: '',
    llm_generated: false,
    confidence: 2,
  }
}

export default function ProposePage() {
  const navigate = useNavigate()
  // Verified live 2026-12-27: /sessions/my-enrolled-course-classes trả array LỚP (có course_class_id).
  // Với ai không đăng ký lớp nào array RỖNG (không phải error) — bug cũ: fallback chỉ bật khi isError
  // và `??` không rơi qua array rỗng → dropdown môn trống trơn, không thể đề xuất.
  const classes = useQuery({ queryKey: ['enrolled-classes'], queryFn: enrolledApi.classes })
  const hasClasses = (classes.data?.length ?? 0) > 0
  // Chỉ cần fallback môn public khi không có lớp nào (giảng viên / chưa đăng ký)
  const subjectsAll = useQuery({
    queryKey: ['subjects'],
    queryFn: subjectApi.all,
    enabled: classes.isSuccess && !hasClasses,
  })
  const [title, setTitle] = useState('')
  const [content, setContent] = useState('')
  const [subjectId, setSubjectId] = useState<number | ''>('')
  const [courseClassId, setCourseClassId] = useState<number | ''>('')
  // Backend yêu cầu tối thiểu 3 câu hỏi mỗi phiên
  const [questions, setQuestions] = useState<ProposeQuestion[]>([emptyQuestion(), emptyQuestion(), emptyQuestion()])
  const [error, setError] = useState<string | null>(null)

  const propose = useMutation({
    mutationFn: () =>
      sessionApi.propose({
        title: title.trim(),
        content: content.trim() || undefined,
        subject_id: Number(subjectId),
        course_class_id: courseClassId === '' ? undefined : Number(courseClassId),
        questions,
      }),
    onSuccess: (d) => {
      const warn = d.duplicate_warnings?.length ? ` — cảnh báo trùng lặp ${d.duplicate_warnings.length} câu` : ''
      toast(`Đã gửi phiên #${d.session_id} (${d.questions_count} câu, trạng thái ${d.status})${warn}`, 'success')
      navigate('/questions/my-submissions')
    },
    onError: (e: Error) => setError(e.message),
  })

  function updateQ(i: number, patch: Partial<ProposeQuestion>) {
    setQuestions((qs) => qs.map((q, idx) => (idx === i ? { ...q, ...patch } : q)))
  }

  function validate(): string | null {
    if (!title.trim()) return 'Vui lòng nhập tiêu đề phiên.'
    if (!subjectId) return 'Vui lòng chọn môn học.'
    if (questions.length < 3) return 'Mỗi phiên cần ít nhất 3 câu hỏi.'
    for (const [i, q] of questions.entries()) {
      if (!q.content.trim()) return `Câu ${i + 1}: thiếu nội dung.`
      const filled = q.options.filter((o) => o.text.trim())
      if (filled.length < 2) return `Câu ${i + 1}: cần ít nhất 2 phương án.`
      if (!q.options.some((o) => o.is_correct && o.text.trim())) return `Câu ${i + 1}: chưa chọn đáp án đúng.`
      if (q.confidence !== undefined && (q.confidence < 0 || q.confidence > 4)) return `Câu ${i + 1}: confidence phải trong [0;4].`
    }
    return null
  }

  function submit() {
    const err = validate()
    if (err) return setError(err)
    setError(null)
    propose.mutate()
  }

  const list = subjectsAll.data ?? []
  if (classes.isPending) return <Spinner />
  if (classes.isError) {
    return <ErrorBox error={classes.error} onRetry={() => classes.refetch()} />
  }
  if (!hasClasses && subjectsAll.isPending) return <Spinner />
  if (!hasClasses && subjectsAll.isError) {
    return <ErrorBox error={subjectsAll.error} onRetry={() => subjectsAll.refetch()} />
  }

  return (
    <>
      <h1 className="text-xl font-bold">Đề xuất câu hỏi</h1>
      {!hasClasses && list.length > 0 && (
        <p className="text-xs text-textMuted">Bạn chưa đăng ký lớp học phần nào — hiển thị tất cả môn học (đề xuất có thể bị từ chối nếu backend yêu cầu mã lớp).</p>
      )}

      <div className="card space-y-3">
        <div>
          <label className="label">Môn học / Lớp học phần</label>
          {classes.isSuccess && classes.data.length > 0 ? (
            <select
              className="input"
              value={courseClassId}
              onChange={(e) => {
                const cls = classes.data.find((c) => c.course_class_id === Number(e.target.value))
                setCourseClassId(Number(e.target.value) || '')
                setSubjectId(cls ? cls.subject_id : '')
              }}
            >
              <option value="">-- Chọn lớp học phần --</option>
              {classes.data.map((c) => (
                <option key={c.course_class_id} value={c.course_class_id}>
                  {c.subject_name} — lớp {c.class_code} ({c.lecturer_name})
                </option>
              ))}
            </select>
          ) : (
            <select className="input" value={subjectId} onChange={(e) => setSubjectId(Number(e.target.value) || '')}>
              <option value="">-- Chọn môn --</option>
              {list.map((s) => (
                <option key={s.subject_id} value={s.subject_id}>
                  {s.code} - {s.name}
                </option>
              ))}
            </select>
          )}
          {classes.isSuccess && classes.data.length === 0 && (
            <p className="text-xs text-textMuted mt-1">
              Không lấy được lớp học phần — đề xuất có thể bị từ chối nếu backend yêu cầu mã lớp.
            </p>
          )}
        </div>
        <div>
          <label className="label">Tiêu đề phiên</label>
          <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="VD: Ôn tập chương 3" />
        </div>
        <div>
          <label className="label">Mô tả (tuỳ chọn)</label>
          <textarea className="input" value={content} onChange={(e) => setContent(e.target.value)} />
        </div>
      </div>

      {questions.map((q, i) => (
        <div key={i} className="card space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold">Câu {i + 1}</h3>
            {questions.length > 1 && (
              <button className="btn-ghost text-danger" onClick={() => setQuestions((qs) => qs.filter((_, idx) => idx !== i))}>
                Xoá
              </button>
            )}
          </div>
          <textarea
            className="input"
            placeholder="Nội dung câu hỏi"
            value={q.content}
            onChange={(e) => updateQ(i, { content: e.target.value })}
          />
          <div className="space-y-2">
            {q.options.map((o, oi) => (
              <div key={o.key} className="flex items-center gap-2">
                <input
                  type="radio"
                  name={`correct-${i}`}
                  checked={o.is_correct}
                  onChange={() =>
                    updateQ(i, { options: q.options.map((x, xi) => ({ ...x, is_correct: xi === oi })) })
                  }
                  title="Đáp án đúng"
                />
                <span className="w-5 font-semibold">{o.key}</span>
                <input
                  className="input"
                  placeholder={`Phương án ${o.key}`}
                  value={o.text}
                  onChange={(e) =>
                    updateQ(i, { options: q.options.map((x, xi) => (xi === oi ? { ...x, text: e.target.value } : x)) })
                  }
                />
              </div>
            ))}
          </div>
          <textarea
            className="input"
            placeholder="Giải thích đáp án (tuỳ chọn)"
            value={q.explanation}
            onChange={(e) => updateQ(i, { explanation: e.target.value })}
          />
          <div className="flex flex-wrap items-center gap-4 text-sm">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={q.llm_generated}
                onChange={(e) => updateQ(i, { llm_generated: e.target.checked })}
              />
              Câu hỏi do AI tạo
            </label>
            <label className="flex items-center gap-2">
              Độ tự tin
              <input
                type="range"
                min={0}
                max={4}
                step={0.5}
                value={q.confidence}
                onChange={(e) => updateQ(i, { confidence: Number(e.target.value) })}
              />
              <b>{q.confidence}</b>/4
            </label>
          </div>
        </div>
      ))}

      <div className="flex gap-2">
        <button className="btn-ghost" onClick={() => setQuestions((qs) => [...qs, emptyQuestion()])}>
          + Thêm câu hỏi
        </button>
        <button className="btn-primary ml-auto" onClick={submit} disabled={propose.isPending}>
          {propose.isPending ? 'Đang gửi...' : 'Gửi đề xuất'}
        </button>
      </div>
      {error && <ErrorBox error={new Error(error)} />}
    </>
  )
}
