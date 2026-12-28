import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useInfiniteQuery, useMutation, useQuery } from '@tanstack/react-query'
import { CheckCircle2, Database, Eye, FileSpreadsheet, FileText, Plus } from 'lucide-react'
import { examApi, subjectApi } from '@/api/endpoints'
import { useInfiniteScroll } from '@/lib/infiniteScroll'
import { Badge, CardSkeleton, downloadFileUrl, EmptyState, ErrorBox, Modal, Spinner, timeAgo, OptionImage, resolveMediaUrl } from '@/components/ui'
import { toast } from '@/lib/toast'

// Modal xem chi tiết đề thi (GET /lecturer/exams/{id})
// Verified live: correct answer nằm ở option.is_correct — KHÔNG phải question.correct_answer
function ExamDetailModal({ examId, onClose }: { examId: number | null; onClose: () => void }) {
  const q = useQuery({
    queryKey: ['exam-detail', examId],
    queryFn: () => examApi.detail(examId!),
    enabled: examId != null,
  })
  return (
    <Modal open={examId != null} onClose={onClose} title={q.data ? `${q.data.title} (${q.data.question_count} câu)` : 'Chi tiết đề thi'}>
      {q.isPending && <CardSkeleton />}
      {q.isError && <ErrorBox error={q.error} onRetry={() => q.refetch()} />}
      {q.isSuccess && q.data && (
        <div className="space-y-3">
          {q.data.questions?.length ? (
            q.data.questions.map((item, i) => (
              <div key={item.question_id} className="text-sm space-y-1.5 border-b border-border pb-3 last:border-0">
                <div className="font-medium flex gap-2">
                  <span className="text-textMuted shrink-0">{i + 1}.</span>
                  <span>{item.content}</span>
                </div>
                {item.image_urls?.map((u, j) => (
                  <img key={j} src={resolveMediaUrl(u) ?? ''} alt="" className="ml-6 max-h-48 max-w-full rounded" />
                ))}
                <ul className="pl-6 space-y-1">
                  {item.options.map((o) => (
                    <li key={o.key} className={`flex items-start gap-1.5 ${o.is_correct ? 'font-semibold text-success' : ''}`}>
                      {o.is_correct && <CheckCircle2 size={14} className="mt-0.5 shrink-0" />}
                      <span>
                        {o.key}. {o.text}
                        <OptionImage option={o} />
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ))
          ) : (
            <p className="text-sm text-textMuted">Đề chưa có danh sách câu hỏi.</p>
          )}
        </div>
      )}
    </Modal>
  )
}

function DifficultyBadges({ s }: { s?: { easy_count: number; medium_count: number; hard_count: number; unclassified_count?: number } | null }) {
  if (!s) return null
  const parts: [string, number, string][] = [
    ['Dễ', s.easy_count, 'text-success'],
    ['TB', s.medium_count, 'text-warningText'],
    ['Khó', s.hard_count, 'text-danger'],
  ]
  if ((s.unclassified_count ?? 0) > 0) parts.push(['Chưa PL', s.unclassified_count ?? 0, 'text-textMuted'])
  return (
    <span className="inline-flex gap-2 text-xs">
      {parts.map(([label, n, cls]) => (
        <span key={label} className={cls}>
          {label} <b>{n}</b>
        </span>
      ))}
    </span>
  )
}

export default function ExamsPage() {
  const [exporting, setExporting] = useState<string | null>(null)
  const [detailId, setDetailId] = useState<number | null>(null)

  const q = useInfiniteQuery({
    queryKey: ['my-exams'],
    queryFn: ({ pageParam }) => examApi.myExams(pageParam, 10),
    initialPageParam: null as string | number | null,
    getNextPageParam: (last) => (last.pagination.has_next ? last.pagination.after : undefined),
  })
  const sentinel = useInfiniteScroll(q)

  // API exportBank bắt buộc subject_id -> cần chọn môn trước khi xuất
  const subjects = useQuery({ queryKey: ['subjects'], queryFn: subjectApi.all })
  const [bankSubject, setBankSubject] = useState<number | ''>('')
  const bankSubjectId = bankSubject || subjects.data?.[0]?.subject_id

  const exportBank = useMutation({
    mutationFn: () => examApi.exportBank(bankSubjectId!),
    onSuccess: (d) => {
      downloadFileUrl(d.download_url)
      toast('Đang tải ngân hàng câu hỏi xuống', 'success')
    },
    onError: (e: Error) => toast(`Xuất ngân hàng thất bại: ${e.message}`, 'error'),
  })

  // key = `${examId}:${format}` de 2 nut cua cung 1 de hien thi loading doc lap
  async function onExport(examId: number, format: 'PDF' | 'EXCEL') {
    const key = `${examId}:${format}`
    setExporting(key)
    try {
      const d = await examApi.export(examId, format, true)
      downloadFileUrl(d.download_url)
      toast(`Đang tải đề thi ${format} xuống`, 'success')
    } catch (e) {
      toast(`Xuất ${format} thất bại: ${(e as Error).message}`, 'error')
    } finally {
      setExporting(null)
    }
  }

  const items = q.data?.pages.flatMap((p) => p.items) ?? []

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="page-title mr-auto">Đề thi của tôi</h1>
        <select
          className="input !py-1.5 text-sm !w-auto max-w-[180px]"
          value={bankSubjectId ?? ''}
          onChange={(e) => setBankSubject(Number(e.target.value))}
          title="Môn học cần xuất ngân hàng câu hỏi" aria-label="Môn học cần xuất ngân hàng câu hỏi"
        >
          {(subjects.data ?? []).map((s) => (
            <option key={s.subject_id} value={s.subject_id}>{s.name}</option>
          ))}
        </select>
        <button
          className="btn-ghost text-sm inline-flex items-center gap-1"
          disabled={exportBank.isPending || !bankSubjectId}
          onClick={() => exportBank.mutate()}
          title="Xuất toàn bộ câu hỏi ngân hàng của môn đã chọn"
        >
          <Database size={14} />
          {exportBank.isPending ? 'Đang xuất...' : 'Xuất ngân hàng'}
        </button>
        <Link to="/lecturer/exams/new" className="btn-primary inline-flex items-center gap-1">
          <Plus size={16} /> Tạo đề thi
        </Link>
      </div>

      {q.isPending && <CardSkeleton />}
      {q.isError && <ErrorBox error={q.error} onRetry={() => q.refetch()} />}
      {q.isSuccess && items.length === 0 && (
        <EmptyState icon={<FileText size={32} />}>Chưa có đề thi nào. Tạo đề đầu tiên!</EmptyState>
      )}

      <div className="space-y-3">
        {items.map((e) => (
          <div key={e.exam_id} className="card flex flex-wrap items-center gap-3">
            <div className="min-w-0 basis-full sm:basis-0 sm:flex-1">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-semibold [overflow-wrap:anywhere]">{e.title || `Đề thi #${e.exam_id}`}</span>
                <Badge>{e.question_count} câu</Badge>
              </div>
              <div className="text-xs text-textMuted mt-0.5 flex items-center gap-2 flex-wrap">
                <span>{e.subject_name} · {timeAgo(e.created_at)}</span>
                <DifficultyBadges s={e.statistic} />
              </div>
            </div>
            <div className="flex gap-2 shrink-0">
              <button className="btn-ghost text-sm inline-flex items-center gap-1" onClick={() => setDetailId(e.exam_id)}>
                <Eye size={14} /> Chi tiết
              </button>
              <button
                className="btn-ghost text-sm inline-flex items-center gap-1"
                disabled={exporting === `${e.exam_id}:PDF`}
                onClick={() => onExport(e.exam_id, 'PDF')}
                title="Tải đề thi dạng PDF (kèm đáp án)"
              >
                <FileText size={14} />
                {exporting === `${e.exam_id}:PDF` ? 'Đang xuất...' : 'PDF'}
              </button>
              <button
                className="btn-ghost text-sm inline-flex items-center gap-1"
                disabled={exporting === `${e.exam_id}:EXCEL`}
                onClick={() => onExport(e.exam_id, 'EXCEL')}
                title="Tải đề thi dạng Excel (kèm đáp án)"
              >
                <FileSpreadsheet size={14} />
                {exporting === `${e.exam_id}:EXCEL` ? 'Đang xuất...' : 'Excel'}
              </button>
            </div>
          </div>
        ))}
      </div>

      <div ref={sentinel} className="py-2 flex justify-center">
        {q.isFetchingNextPage && <Spinner label="" />}
      </div>

      <ExamDetailModal examId={detailId} onClose={() => setDetailId(null)} />
    </>
  )
}