import { useState } from 'react'
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { gameApi } from '@/api/endpoints'
import type { ReportStatus } from '@/api/types'
import { Badge, CardSkeleton, EmptyState, ErrorBox, Modal, timeAgo, OptionImage } from '@/components/ui'
import { toast } from '@/lib/toast'

const LABEL: Record<ReportStatus, string> = { PENDING: 'Chờ xử lý', CONFIRMED: 'Đã xác nhận', REJECTED: 'Đã bác bỏ' }

function ReportModal({ id, onClose }: { id: number; onClose: () => void }) {
  const qc = useQueryClient()
  const [notes, setNotes] = useState<Record<string, string>>({})
  const q = useQuery({ queryKey: ['error-report', id], queryFn: () => gameApi.errorReport(id) })
  const review = useMutation({
    mutationFn: (v: { key: string; ok: boolean }) =>
      gameApi.reviewErrorReport(id, v.key, v.ok, notes[v.key]?.trim() || undefined),
    onSuccess: (_, v) => {
      toast(v.ok ? 'Đã xác nhận câu hỏi có lỗi' : 'Đã bác bỏ báo lỗi', 'success')
      qc.invalidateQueries({ queryKey: ['error-report', id] })
      qc.invalidateQueries({ queryKey: ['error-reports'] })
      qc.invalidateQueries({ queryKey: ['error-report-counts'] })
    },
    onError: (e: Error) => toast(e.message, 'error'),
  })
  return (
    <Modal open onClose={onClose} title={`Báo lỗi câu #${id}`}>
      {q.isPending && <CardSkeleton />}
      {q.isError && <ErrorBox error={q.error} onRetry={() => q.refetch()} />}
      {q.isSuccess && (
        <>
          <p className="text-sm whitespace-pre-wrap font-medium">{q.data.content}</p>
          <ul className="space-y-1">
            {q.data.options?.map((o) => (
              <li key={o.key} className={`text-sm rounded px-2 py-1 ${o.is_correct ? 'bg-success/10 text-success font-medium' : 'bg-bg'}`}>
                <b>{o.key}.</b> {o.text}
                <OptionImage option={o} />
              </li>
            ))}
          </ul>
          {q.data.explanation && <p className="text-xs text-textMuted">Giải thích: {q.data.explanation}</p>}
          {q.data.reports?.map((r) => (
            <div key={r.report_key} className="rounded-lg border border-border p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs text-textMuted">{r.staff_request ? 'Giảng viên đề nghị xem lại' : 'Sinh viên báo'} · {timeAgo(r.created_at)}</span>
                <Badge tone={r.status === 'CONFIRMED' ? 'success' : r.status === 'REJECTED' ? 'danger' : 'muted'}>{LABEL[r.status]}</Badge>
              </div>
              <p className="text-sm whitespace-pre-wrap">{r.description || 'Không có mô tả.'}</p>
              {r.status === 'PENDING' ? (
                <>
                  <input
                    className="input text-sm" maxLength={500} aria-label="Ghi chú xử lý" placeholder="Ghi chú xử lý (tuỳ chọn)"
                    value={notes[r.report_key] ?? ''}
                    onChange={(e) => setNotes((n) => ({ ...n, [r.report_key]: e.target.value }))}
                  />
                  <div className="flex gap-2">
                    <button className="btn-primary flex-1" disabled={review.isPending} onClick={() => review.mutate({ key: r.report_key, ok: true })}>Xác nhận có lỗi</button>
                    <button className="btn-ghost flex-1" disabled={review.isPending} onClick={() => review.mutate({ key: r.report_key, ok: false })}>Bác bỏ</button>
                  </div>
                </>
              ) : (
                r.review_note && <p className="text-xs text-textMuted">Ghi chú: {r.review_note}</p>
              )}
            </div>
          ))}
        </>
      )}
    </Modal>
  )
}

// Game 5 "Thợ săn lỗi": sinh viên báo câu sai, giảng viên xác nhận hoặc bác bỏ
export default function ErrorReports() {
  const [status, setStatus] = useState<ReportStatus>('PENDING')
  const [open, setOpen] = useState<number | null>(null)
  const counts = useQuery({ queryKey: ['error-report-counts'], queryFn: gameApi.errorReportCounts })
  const q = useInfiniteQuery({
    queryKey: ['error-reports', status],
    queryFn: ({ pageParam }) => gameApi.errorReports(status, pageParam),
    initialPageParam: 0,
    getNextPageParam: (last, all) => (last.has_more ? all.length : undefined),
  })
  const items = q.data?.pages.flatMap((p) => p.items ?? []) ?? []
  const num = { PENDING: counts.data?.pending, CONFIRMED: counts.data?.confirmed, REJECTED: counts.data?.rejected }
  return (
    <>
      <div className="flex flex-wrap gap-2">
        {(Object.keys(LABEL) as ReportStatus[]).map((s) => (
          <button key={s} aria-pressed={status === s} className={status === s ? 'btn-primary' : 'btn-ghost'} onClick={() => setStatus(s)}>
            {LABEL[s]}{num[s] != null ? ` (${num[s]})` : ''}
          </button>
        ))}
      </div>
      {q.isPending && <CardSkeleton />}
      {q.isError && <ErrorBox error={q.error} onRetry={() => q.refetch()} />}
      {q.isSuccess && items.length === 0 && <EmptyState>Không có báo lỗi nào ở mục này.</EmptyState>}
      {items.map((r) => (
        <button key={r.question_id} className="card w-full text-left hover:bg-hoverBg space-y-1" onClick={() => setOpen(r.question_id)}>
          <div className="flex flex-wrap items-center gap-2 text-xs text-textMuted">
            <Badge tone="danger">{r.report_count} báo lỗi</Badge>
            <span>{r.subject_name}{r.class_code ? ` · Lớp ${r.class_code}` : ''}</span>
            <span>{timeAgo(r.last_activity)}</span>
          </div>
          <p className="text-sm line-clamp-2">{r.content}</p>
        </button>
      ))}
      {q.hasNextPage && (
        <button className="btn-ghost w-full" disabled={q.isFetchingNextPage} onClick={() => q.fetchNextPage()}>Xem thêm</button>
      )}
      {open != null && <ReportModal id={open} onClose={() => setOpen(null)} />}
    </>
  )
}
