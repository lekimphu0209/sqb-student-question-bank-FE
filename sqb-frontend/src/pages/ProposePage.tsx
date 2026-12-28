import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { classApi, enrolledApi, sessionApi, topicApi } from '@/api/endpoints'
import type { Difficulty, ProposeQuestion } from '@/api/types'
import { ErrorBox, Spinner, PageHeader } from '@/components/ui'
import { toast } from '@/lib/toast'
import { loadDraft, saveDraft } from '@/lib/proposeDraft'
import { useAuthStore } from '@/store/auth'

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
  const qc = useQueryClient()
  const myId = useAuthStore((s) => s.user?.user_id ?? 0)
  const teaches = useAuthStore((s) => s.user?.role !== 'STUDENT') // sinh viên gọi sẽ bị 403
  const [draft] = useState(() => loadDraft(myId))
  const [restored, setRestored] = useState(!!draft)
  // Verified live 2026-12-27: propose BẮT BUỘC course_class_id (không có -> 400) — không có
  // đường đề xuất theo môn thuần. Nguồn lớp hợp lệ gồm: lớp sinh viên đã đăng ký
  // (/sessions/my-enrolled-course-classes) + lớp giảng viên phụ trách (probe: GV propose
  // vào lớp mình dạy được chấp nhận, 201). Truy vấn lớp GV lỗi 403 với sinh viên -> bỏ qua lỗi.
  const enrolled = useQuery({ queryKey: ['enrolled-classes'], queryFn: enrolledApi.classes })
  const teaching = useQuery({ queryKey: ['my-classes'], queryFn: classApi.myClasses, retry: false, enabled: teaches })
  // Gộp + khử trùng theo course_class_id
  const classes = (() => {
    const map = new Map<number, { course_class_id: number; subject_id: number; label: string }>()
    for (const c of enrolled.data ?? []) {
      const id = Number(c.course_class_id)
      // Lớp của học kỳ cũ vẫn nằm trong danh sách nhưng backend không nhận đề xuất
      if (!id || c.can_propose === false) continue
      map.set(id, {
        course_class_id: id,
        subject_id: Number(c.subject_id),
        label: `${c.subject_name ?? ''} — lớp ${c.class_code ?? id}${c.lecturer_name ? ` (${c.lecturer_name})` : ''}`,
      })
    }
    for (const c of teaching.data ?? []) {
      const id = Number(c.course_class_id)
      if (!id || map.has(id)) continue
      map.set(id, {
        course_class_id: id,
        subject_id: Number(c.subject_id),
        label: `${c.subject_name ?? ''} — lớp ${c.class_code ?? id} (bạn phụ trách)`,
      })
    }
    return [...map.values()]
  })()
  const hasClasses = classes.length > 0
  const [title, setTitle] = useState(draft?.title ?? '')
  const [content, setContent] = useState(draft?.content ?? '')
  const [subjectId, setSubjectId] = useState<number | ''>(draft?.subjectId ?? '')
  const [courseClassId, setCourseClassId] = useState<number | ''>(draft?.courseClassId ?? '')
  // Backend yêu cầu tối thiểu 3 câu hỏi mỗi phiên
  const [questions, setQuestions] = useState<ProposeQuestion[]>(() => draft?.questions ?? [emptyQuestion(), emptyQuestion(), emptyQuestion()])
  const [error, setError] = useState<string | null>(null)
  const sent = useRef(false)
  useEffect(() => {
    if (!sent.current) saveDraft(myId, { title, content, subjectId, courseClassId, questions })
  }, [myId, title, content, subjectId, courseClassId, questions])

  function clearDraft() {
    setTitle('')
    setContent('')
    setSubjectId('')
    setCourseClassId('')
    setQuestions([emptyQuestion(), emptyQuestion(), emptyQuestion()])
    setError(null)
    setRestored(false)
  }
  const topics = useQuery({ queryKey: ['topics', subjectId], queryFn: () => topicApi.list(Number(subjectId)), enabled: !!subjectId })

  const propose = useMutation({
    mutationFn: () =>
      sessionApi.propose({
        title: title.trim(),
        content: content.trim() || undefined,
        subject_id: Number(subjectId),
        course_class_id: courseClassId === '' ? undefined : Number(courseClassId),
        // Bỏ phương án để trống: backend lưu nguyên thì người luyện tập thấy ô rỗng
        // và đánh lại A, B, C... để không bị nhảy chữ cái
        questions: questions.map((q) => ({
          ...q,
          options: q.options.filter((o) => o.text.trim()).map((o, i) => ({ ...o, key: KEYS[i], text: o.text.trim() })),
        })),
      }),
    onSuccess: (d) => {
      sent.current = true
      saveDraft(myId, null)
      qc.invalidateQueries({ queryKey: ['my-submissions'] })
      toast(`Đã gửi ${d.question_count ?? questions.length} câu hỏi, chờ giảng viên duyệt`, 'success')
      navigate('/questions/my-submissions')
    },
    onError: (e: Error) => setError(e.message),
  })

  function updateQ(i: number, patch: Partial<ProposeQuestion>) {
    setQuestions((qs) => qs.map((q, idx) => (idx === i ? { ...q, ...patch } : q)))
  }

  function validate(): string | null {
    if (!title.trim()) return 'Vui lòng nhập tiêu đề phiên.'
    if (!subjectId || !classes.some((c) => c.course_class_id === courseClassId)) return 'Vui lòng chọn lớp học phần.'
    if (questions.length < 3) return 'Mỗi phiên cần ít nhất 3 câu hỏi.'
    for (const [i, q] of questions.entries()) {
      if (!q.content.trim()) return `Câu ${i + 1}: thiếu nội dung.`
      const filled = q.options.filter((o) => o.text.trim())
      if (filled.length < 2) return `Câu ${i + 1}: cần ít nhất 2 phương án.`
      if (new Set(filled.map((o) => o.text.trim().toLowerCase())).size < filled.length) return `Câu ${i + 1}: có hai phương án trùng nhau.`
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

  if (enrolled.isPending) return <Spinner />
  if (enrolled.isError) {
    return <ErrorBox error={enrolled.error} onRetry={() => enrolled.refetch()} />
  }

  return (
    <>
      <PageHeader title="Đề xuất câu hỏi" desc="Mỗi phiên cần ít nhất 3 câu. Giảng viên duyệt xong, câu hỏi sẽ vào ngân hàng để cả lớp luyện tập." />
      {restored && (
        <div className="card flex flex-wrap items-center justify-between gap-2 text-sm">
          <span>Đã mở lại bản nháp bạn soạn trước đó.</span>
          <button className="btn-ghost text-danger" onClick={clearDraft}>Xoá nháp</button>
        </div>
      )}
      {!hasClasses && (
        <p className="text-xs text-danger">
          Bạn không đăng ký hay phụ trách lớp học phần nào — backend bắt buộc đề xuất gắn với một lớp nên hiện không thể gửi đề xuất.
        </p>
      )}

      <div className="card space-y-3">
        <div>
          <label className="label" htmlFor="propose-page-1">Lớp học phần *</label>
          <select id="propose-page-1"
            className="input"
            value={courseClassId}
            disabled={!hasClasses}
            onChange={(e) => {
              const cls = classes.find((x) => x.course_class_id === Number(e.target.value))
              setCourseClassId(Number(e.target.value) || '')
              setSubjectId(cls ? cls.subject_id : '')
              // Chủ đề thuộc về môn: đổi môn thì chủ đề cũ không còn hợp lệ
              if (cls?.subject_id !== subjectId) setQuestions((qs) => qs.map((q) => ({ ...q, topic_id: undefined })))
            }}
          >
            <option value="">-- Chọn lớp học phần --</option>
            {classes.map((x) => (
              <option key={x.course_class_id} value={x.course_class_id}>
                {x.label}
              </option>
            ))}
          </select>
        </div>
        <p className="text-xs text-textMuted">Chỉ giảng viên phụ trách lớp bạn chọn mới thấy và duyệt được phiên này.</p>
        <div>
          <label className="label" htmlFor="propose-page-2">Tiêu đề phiên</label>
          <input id="propose-page-2" className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="VD: Ôn tập chương 3" />
        </div>
        <div>
          <label className="label" htmlFor="propose-page-3">Mô tả (tuỳ chọn)</label>
          <textarea id="propose-page-3" className="input" value={content} onChange={(e) => setContent(e.target.value)} />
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
            aria-label={`Nội dung câu ${i + 1}`}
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
                  aria-label={`Câu ${i + 1}: ${o.key} là đáp án đúng`}
                />
                <span className="w-5 font-semibold">{o.key}</span>
                <input
                  className="input"
                  placeholder={`Phương án ${o.key}`}
                  aria-label={`Câu ${i + 1}, phương án ${o.key}`}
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
            aria-label={`Giải thích câu ${i + 1}`}
            value={q.explanation}
            onChange={(e) => updateQ(i, { explanation: e.target.value })}
          />
          <div className="grid gap-3 sm:grid-cols-2">
            <select className="input" aria-label={`Chủ đề câu ${i + 1}`} value={q.topic_id ?? ''} disabled={!topics.data?.length} onChange={(e) => updateQ(i, { topic_id: Number(e.target.value) || undefined })}>
              <option value="">{subjectId ? 'Chủ đề (tuỳ chọn)' : 'Chọn lớp để xem chủ đề'}</option>
              {topics.data?.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
            <select className="input" aria-label={`Độ khó câu ${i + 1}`} value={q.difficulty ?? 'UNCLASSIFIED'} onChange={(e) => updateQ(i, { difficulty: e.target.value as Difficulty })}>
              <option value="UNCLASSIFIED">Độ khó: chưa phân loại</option>
              <option value="EASY">Dễ</option>
              <option value="MEDIUM">Trung bình</option>
              <option value="HARD">Khó</option>
            </select>
          </div>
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
