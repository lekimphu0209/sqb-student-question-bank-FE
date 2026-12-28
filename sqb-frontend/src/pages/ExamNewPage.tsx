import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, Shuffle, KeyRound, Users } from 'lucide-react'
import { classApi, examApi, subjectApi } from '@/api/endpoints'
import { toast } from '@/lib/toast'
import { CardSkeleton, ErrorBox } from '@/components/ui'

export default function ExamNewPage() {
  const navigate = useNavigate()
  const qc = useQueryClient()
  const subjects = useQuery({ queryKey: ['subjects'], queryFn: subjectApi.all })
  const classes = useQuery({ queryKey: ['my-classes'], queryFn: classApi.myClasses })

  const [subjectId, setSubjectId] = useState<number | ''>('')
  const [title, setTitle] = useState('')
  const [count, setCount] = useState(20)
  // Giữ phần trăm nguyên, chỉ chia 100 lúc gửi: cộng số lẻ kiểu 0.1 + 0.7 + 0.2 không ra đúng 1
  const [easy, setEasy] = useState(40)
  const [medium, setMedium] = useState(40)
  const [hard, setHard] = useState(20)
  const [shuffle, setShuffle] = useState(true)
  const [answerKey, setAnswerKey] = useState(true)
  const [classIds, setClassIds] = useState<Set<number>>(new Set())
  const [error, setError] = useState<string | null>(null)

  const generate = useMutation({
    mutationFn: () =>
      examApi.generate({
        subject_id: Number(subjectId),
        title: title.trim() || undefined,
        question_count: count,
        difficulty_distribution: { easy: easy / 100, medium: medium / 100, hard: hard / 100, unclassified: unclassified / 100 },
        shuffle_options: shuffle,
        include_answer_key: answerKey,
        class_ids: [...classIds],
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['my-exams'] })
      toast('Đã tạo đề thi', 'success')
      navigate('/lecturer/exams')
    },
    onError: (e: Error) => setError(e.message),
  })

  const bank = useQuery({ queryKey: ['bank-summary', subjectId], queryFn: () => examApi.bankSummary(Number(subjectId)), enabled: !!subjectId, retry: false })
  const distSum = easy + medium + hard
  const unclassified = Math.max(0, 100 - distSum)
  const classForSubject = classes.data?.filter((c) => c.subject_id === subjectId) ?? []

  function toggleClass(id: number) {
    setClassIds((s) => {
      const n = new Set(s)
      if (n.has(id)) n.delete(id)
      else n.add(id)
      return n
    })
  }

  function submit() {
    if (!subjectId) return setError('Vui lòng chọn môn học.')
    if (classIds.size === 0) return setError('Vui lòng chọn ít nhất 1 lớp.')
    if (!Number.isInteger(count) || count < 1) return setError('Số câu hỏi phải là số nguyên từ 1 trở lên.')
    if (distSum > 100) return setError('Tổng tỉ lệ độ khó không được vượt quá 100%.')
    setError(null)
    generate.mutate()
  }

  if (subjects.isPending || classes.isPending) return <CardSkeleton />
  if (subjects.isError) return <ErrorBox error={subjects.error} onRetry={() => subjects.refetch()} />
  if (classes.isError) return <ErrorBox error={classes.error} onRetry={() => classes.refetch()} />

  return (
    <>
      <div className="flex items-center justify-between">
        <h1 className="page-title">Tạo đề thi</h1>
        <Link to="/lecturer/exams" className="text-sm text-textMuted hover:text-primary inline-flex items-center gap-1"><ArrowLeft size={14} /> Danh sách đề</Link>
      </div>

      <div className="card space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="exam-new-page-1">Môn học *</label>
            <select id="exam-new-page-1" className="input" value={subjectId} onChange={(e) => { setSubjectId(Number(e.target.value) || ''); setClassIds(new Set()) }}>
              <option value="">-- Chọn môn --</option>
              {subjects.data?.map((s) => (
                <option key={s.subject_id} value={s.subject_id}>{s.code} - {s.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="exam-new-page-2">Số câu hỏi *</label>
            <input id="exam-new-page-2" className="input" type="number" min={1} value={count} onChange={(e) => setCount(Number(e.target.value))} />
          </div>
        </div>

        {bank.data && (
          <div className={`rounded-lg px-3 py-2.5 text-sm ${bank.data.total_questions < count ? 'bg-danger/10' : 'bg-bg'}`}>
            <b>Ngân hàng có {bank.data.total_questions} câu dùng được</b>
            <div className="text-xs text-textMuted">
              {bank.data.statistic.easy_count} dễ · {bank.data.statistic.medium_count} trung bình · {bank.data.statistic.hard_count} khó · {bank.data.statistic.unclassified_count} chưa phân loại
            </div>
            {bank.data.topics?.length > 0 && (
              <div className="text-xs text-textMuted">{bank.data.topics.map((t) => `${t.topic_name ?? 'Chưa có chủ đề'}: ${t.total_questions}`).join(' · ')}</div>
            )}
            {bank.data.total_questions < count && <div className="text-xs text-danger">Không đủ câu cho đề {count} câu.</div>}
          </div>
        )}
        <div>
          <label className="label" htmlFor="exam-new-page-3">Tiêu đề đề thi</label>
          <input id="exam-new-page-3" className="input" placeholder="VD: Giữa kỳ 2025.1 (để trống hệ thống tự đặt)" value={title} onChange={(e) => setTitle(e.target.value)} />
        </div>

        <div>
          <label className="label">Phân bố độ khó</label>
          <div className="grid grid-cols-3 gap-3">
            {([
              ['Dễ', easy, setEasy, 'text-success'],
              ['Trung bình', medium, setMedium, 'text-warningText'],
              ['Khó', hard, setHard, 'text-danger'],
            ] as const).map(([label, val, set, cls]) => (
              <div key={label} className="rounded-lg border border-border p-2.5">
                <span className={`text-xs font-medium ${cls}`}>{label}</span>
                <div className="flex items-center gap-2 mt-1">
                  <input
                    className="w-full accent-primary"
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    aria-label={`Tỉ lệ câu ${label.toLowerCase()}`}
                    value={val}
                    onChange={(e) => set(Number(e.target.value))}
                  />
                  <b className="text-sm w-10 text-right">{val}%</b>
                </div>
              </div>
            ))}
          </div>
          <p className={`text-xs mt-1.5 ${distSum > 100 ? 'text-danger font-medium' : 'text-textMuted'}`}>
            {distSum > 100
              ? `Tổng ${distSum}% — vượt quá 100%, hãy giảm bớt.`
              : unclassified > 0
                ? `Còn lại ${unclassified}% sẽ lấy câu chưa phân loại độ khó.`
                : 'Tổng 100% — phân bố hợp lệ.'}
          </p>
        </div>

        <div>
          <label className="label inline-flex items-center gap-1"><Users size={13} /> Lớp áp dụng *</label>
          {subjectId === '' && <p className="text-xs text-textMuted">Chọn môn học trước.</p>}
          {subjectId !== '' && classForSubject.length === 0 && (
            <p className="text-xs text-textMuted">Bạn không phụ trách lớp nào của môn này.</p>
          )}
          <div className="space-y-1.5">
            {classForSubject.map((c) => (
              <label key={c.course_class_id} className="flex items-center gap-2 text-sm rounded-lg border border-border px-3 py-2 cursor-pointer hover:bg-hoverBg has-[:checked]:border-primary has-[:checked]:bg-primary/5">
                <input type="checkbox" className="accent-primary" checked={classIds.has(c.course_class_id)} onChange={() => toggleClass(c.course_class_id)} />
                <span className="font-medium">{c.class_code}</span>
                <span className="text-textMuted text-xs">{c.semester_name} · {c.total_students} SV</span>
              </label>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap gap-4 text-sm">
          <label className="flex items-center gap-2 cursor-pointer">
            <input type="checkbox" className="accent-primary" checked={shuffle} onChange={(e) => setShuffle(e.target.checked)} />
            <Shuffle size={14} className="text-textMuted" /> Xáo trộn đáp án
          </label>
          <label className="flex items-center gap-2 cursor-pointer">
            <input type="checkbox" className="accent-primary" checked={answerKey} onChange={(e) => setAnswerKey(e.target.checked)} />
            <KeyRound size={14} className="text-textMuted" /> Kèm đáp án
          </label>
        </div>

        {error && <p className="error-text">{error}</p>}
        <button className="btn-primary w-full" onClick={submit} disabled={generate.isPending}>
          {generate.isPending ? 'Đang tạo đề...' : 'Tạo đề thi'}
        </button>
      </div>
    </>
  )
}