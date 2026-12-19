import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useInfiniteQuery, useMutation } from '@tanstack/react-query'
import { Download, FileText, Eye } from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
import { examApi, subjectApi } from '@/api/endpoints'
import { useInfiniteScroll } from '@/lib/infiniteScroll'
import { Badge, CardSkeleton, EmptyState, ErrorBox, Modal, Spinner, timeAgo } from '@/components/ui'

// Modal xem chi tiết đề thi (GET /exams/{id})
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
              <div key={item.question_id} className="text-sm space-y-1 border-b border-border pb-2 last:border-0">
                <div className="font-medium">{i + 1}. {item.content}</div>
                <ul className="pl-4 space-y-0.5">
                  {item.options.map((o) => (
                    <li
                      key={o.key}
                      className={o.key === item.correct_answer ? 'font-semibold text-success' : ''}
                    >
                      {o.key}. {o.text}
                    </li>
                  ))}
                </ul>
                {item.explanation && <p className="text-xs text-textMuted pl-4">Giải thích: {item.explanation}</p>}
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

export default function ExamsPage() {
  const [exporting, setExporting] = useState<number | null>(null)
  const [exportErr, setExportErr] = useState<string | null>(null)
  const [detailId, setDetailId] = useState<number | null>(null)

  const q = useInfiniteQuery({
    queryKey: ['my-exams'],
    queryFn: ({ pageParam }) => examApi.myExams(pageParam, 10),
    initialPageParam: null as string | number | null,
    getNextPageParam: (last) => (last.pagination.has_next ? last.pagination.after : undefined),
  })
  const sentinel = useInfiniteScroll(q)

  // API mới: exportBank bắt buộc subject_id -> cần chọn môn trước khi xuất
  const subjects = useQuery({ queryKey: ['subjects'], queryFn: subjectApi.all })
  const [bankSubject, setBankSubject] = useState<number | ''>('')
  const bankSubjectId = bankSubject || subjects.data?.[0]?.subject_id

  const exportBank = useMutation({
    mutationFn: () => examApi.exportBank(bankSubjectId!),
    onSuccess: (d) => window.open(d.download_url, '_blank'),
    onError: (e: Error) => setExportErr(e.message),
  })

  async function onExport(examId: number, format: 'PDF' | 'EXCEL') {
    setExportErr(null)
    setExporting(examId)
    try {
      const d = await examApi.export(examId, format, true)
      window.open(d.download_url, '_blank')
    } catch (e) {
      setExportErr((e as Error).message)
    } finally {
      setExporting(null)
    }
  }

  const items = q.data?.pages.flatMap((p) => p.items) ?? []

  return (
    <>
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold">Đề thi của tôi</h1>
        <div className="flex gap-2">
          <select
            className="input !py-1.5 text-sm !w-auto"
            value={bankSubjectId ?? ''}
            onChange={(e) => setBankSubject(Number(e.target.value))}
            title="Môn học cần xuất ngân hàng câu hỏi"
          >
            {(subjects.data ?? []).map((s) => (
              <option key={s.subject_id} value={s.subject_id}>{s.name}</option>
            ))}
          </select>
          <button
            className="btn-ghost text-sm"
            disabled={exportBank.isPending || !bankSubjectId}
            onClick={() => exportBank.mutate()}
            title="Xuất toàn bộ câu hỏi ngân hàng của môn đã chọn"
          >
            {exportBank.isPending ? '...' : (<><Download size={14} className="inline -mt-0.5" /> Xuất ngân hàng</>)}
          </button>
          <Link to="/lecturer/exams/new" className="btn-primary">+ Tạo đề thi</Link>
        </div>
      </div>

      {exportErr && <ErrorBox error={new Error(exportErr)} />}

      {q.isPending && <CardSkeleton />}
      {q.isError && <ErrorBox error={q.error} onRetry={() => q.refetch()} />}
      {q.isSuccess && items.length === 0 && <EmptyState icon={<FileText size={32} />}>Chưa có đề thi nào. Tạo đề đầu tiên!</EmptyState>}

      {items.map((e) => (
        <div key={e.exam_id} className="card space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="font-semibold">{e.title || `Đề thi #${e.exam_id}`}</div>
            <Badge>{e.question_count} câu</Badge>
          </div>
          <div className="text-xs text-textMuted">
            {e.subject_name} · {timeAgo(e.created_at)}
            {e.statistic &&
              ` · Dễ ${e.statistic.easy_count} / TB ${e.statistic.medium_count} / Khó ${e.statistic.hard_count}`}
          </div>
          <div className="flex gap-2 pt-1">
            <button className="btn-ghost text-sm" onClick={() => setDetailId(e.exam_id)}>
              <Eye size={14} className="inline -mt-0.5" /> Chi tiết
            </button>
            <button className="btn-ghost text-sm" disabled={exporting === e.exam_id} onClick={() => onExport(e.exam_id, 'PDF')}>
              {exporting === e.exam_id ? '...' : (<><Download size={14} className="inline -mt-0.5" /> PDF</>)}
            </button>
            <button className="btn-ghost text-sm" disabled={exporting === e.exam_id} onClick={() => onExport(e.exam_id, 'EXCEL')}>
              {exporting === e.exam_id ? '...' : (<><Download size={14} className="inline -mt-0.5" /> Excel</>)}
            </button>
            {e.download_url && (
              <a className="btn-ghost text-sm text-primary" href={e.download_url} target="_blank" rel="noreferrer">
                Link tải
              </a>
            )}
          </div>
        </div>
      ))}

      <div ref={sentinel} className="py-2 flex justify-center">
        {q.isFetchingNextPage && <Spinner label="" />}
      </div>

      <ExamDetailModal examId={detailId} onClose={() => setDetailId(null)} />
    </>
  )
}
