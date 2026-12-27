import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, ImageIcon, Undo2 } from 'lucide-react'
import { ApiError } from '@/api/client'
import { adminReportApi } from '@/api/endpoints'
import type { AdminReportDetail, ModerationAction, ReportSnapshot } from '@/api/types'
import ReportRow from '@/components/ReportRow'
import { Badge, CardSkeleton, ConfirmModal, ErrorBox, Modal, PageHeader } from '@/components/ui'
import { ACTIONS, HISTORY, OUTCOMES, TARGET_STATES, TARGETS, VIOLATIONS, viDateTime } from '@/lib/moderation'
import { toast } from '@/lib/toast'

const REASON_MAX = 500

// Sau khi xử lý hoặc hoàn tác: dùng luôn chi tiết mới backend trả về, làm mới danh sách liên quan
function useApplyDetail(id: string) {
  const qc = useQueryClient()
  return {
    apply: (d: AdminReportDetail) => {
      if (String(d?.report?.id) === id) qc.setQueryData(['admin-report', id], d)
      else qc.invalidateQueries({ queryKey: ['admin-report', id] })
      qc.invalidateQueries({ queryKey: ['admin-reports'] })
      qc.invalidateQueries({ queryKey: ['admin-report-related'] })
    },
    // 409: người khác vừa xử lý — phải tải lại để lấy version mới
    onConflict: (e: Error) => {
      if (e instanceof ApiError && e.status === 409) qc.invalidateQueries({ queryKey: ['admin-report', id] })
    },
  }
}

function ResolveForm({ detail, id }: { detail: AdminReportDetail; id: string }) {
  const { apply, onConflict } = useApplyDetail(id)
  const allowed = detail.allowed_actions ?? []
  const [picked, setPicked] = useState<ModerationAction | null>(null)
  const [days, setDays] = useState(1)
  const [reason, setReason] = useState('')
  const [confirming, setConfirming] = useState(false)
  const action = picked && allowed.includes(picked) ? picked : null
  const run = useMutation({
    mutationFn: () =>
      adminReportApi.resolve(id, {
        version: detail.version,
        action: action!,
        reason: reason.trim(),
        ...(action === 'SUSPEND_ACCOUNT' ? { suspension_days: days } : {}),
      }),
    onSuccess: (d) => {
      toast('Đã đóng báo cáo', 'success')
      setConfirming(false)
      apply(d)
    },
    onError: (e) => {
      setConfirming(false)
      onConflict(e)
    },
  })
  if (!allowed.length) return <section className="card text-sm text-textMuted">Hiện không có quyết định nào áp dụng được cho báo cáo này.</section>
  return (
    <section className="card space-y-3">
      <h2 className="section-title">Quyết định</h2>
      <div className="space-y-2" role="radiogroup" aria-label="Quyết định">
        {allowed.map((a) => (
          <label key={a} className={`flex gap-3 rounded-lg border p-3 cursor-pointer ${action === a ? 'border-primary bg-primary/5' : 'border-border'}`}>
            <input type="radio" name="action" className="mt-1 shrink-0" checked={action === a} onChange={() => setPicked(a)} />
            <span className="text-sm">
              <span className="block font-semibold">{ACTIONS[a]?.label ?? a}</span>
              <span className="block text-textMuted">{ACTIONS[a]?.effect}</span>
            </span>
          </label>
        ))}
      </div>
      {action === 'SUSPEND_ACCOUNT' && (
        <label className="block"><span className="label">Thời hạn đình chỉ</span>
          <select className="input" value={days} onChange={(e) => setDays(Number(e.target.value))}>
            {[1, 7, 30].map((d) => <option key={d} value={d}>{d} ngày</option>)}
          </select>
        </label>
      )}
      <label className="block"><span className="label">Lý do</span>
        <textarea className="input min-h-[80px]" maxLength={REASON_MAX} value={reason} onChange={(e) => setReason(e.target.value)} />
      </label>
      {run.isError && <p className="error-text" role="alert">{run.error.message}</p>}
      <button className="btn-primary w-full" disabled={!action || !reason.trim() || run.isPending} onClick={() => setConfirming(true)}>Đóng báo cáo</button>
      {confirming && action && (
        <ConfirmModal
          title={`${ACTIONS[action].label}?`}
          confirmLabel="Xác nhận"
          danger={action !== 'DISMISS'}
          onConfirm={() => run.mutate()}
          onClose={() => setConfirming(false)}
          pending={run.isPending}
        >
          <p>{ACTIONS[action].effect}{action === 'SUSPEND_ACCOUNT' ? ` Thời hạn: ${days} ngày.` : ''}</p>
          <p>Báo cáo đã đóng thì không mở lại được. Người liên quan sẽ nhận thông báo.</p>
        </ConfirmModal>
      )}
    </section>
  )
}

function ReverseDialog({ detail, id, onClose }: { detail: AdminReportDetail; id: string; onClose: () => void }) {
  const { apply, onConflict } = useApplyDetail(id)
  const [reason, setReason] = useState('')
  const run = useMutation({
    mutationFn: () => adminReportApi.reverse(detail.active_action_id!, reason.trim()),
    onSuccess: (d) => {
      toast('Đã hoàn tác', 'success')
      apply(d)
      onClose()
    },
    onError: onConflict,
  })
  return (
    <Modal open onClose={() => !run.isPending && onClose()} title="Hoàn tác biện pháp">
      <p className="text-sm">{detail.report.target_type === 'USER' ? 'Tài khoản sẽ được gỡ đình chỉ.' : 'Nội dung sẽ hiển thị trở lại.'} Lịch sử xử lý vẫn được giữ.</p>
      <label className="block"><span className="label">Lý do hoàn tác</span>
        <textarea className="input min-h-[80px]" autoFocus maxLength={REASON_MAX} value={reason} onChange={(e) => setReason(e.target.value)} />
      </label>
      {run.isError && <p className="error-text" role="alert">{run.error.message}</p>}
      <button className="btn-primary w-full" disabled={!reason.trim() || run.isPending} onClick={() => run.mutate()}>{run.isPending ? 'Đang xử lý...' : 'Hoàn tác'}</button>
    </Modal>
  )
}

function Evidence({ id }: { id: string }) {
  // Đường dẫn ảnh chỉ sống 120 giây nên lấy mới mỗi lần bấm, không đưa vào cache
  const open = useMutation({ mutationFn: () => adminReportApi.evidence(id), gcTime: 0 })
  return (
    <>
      <button className="btn-ghost" disabled={open.isPending} onClick={() => open.mutate()}>
        <ImageIcon size={16} /> {open.isPending ? 'Đang tải...' : 'Xem ảnh bằng chứng'}
      </button>
      {open.isError && <p className="error-text" role="alert">{open.error.message}</p>}
      {open.data && (
        <Modal open onClose={() => open.reset()} title="Ảnh bằng chứng">
          <img src={open.data.url} alt="Ảnh bằng chứng do người báo cáo gửi" referrerPolicy="no-referrer" className="w-full rounded-lg" />
        </Modal>
      )}
    </>
  )
}

function Snapshot({ title, s }: { title: string; s: ReportSnapshot | null }) {
  return (
    <div className="min-w-0">
      <h3 className="text-xs font-semibold text-textMuted">{title}</h3>
      <p className="text-sm whitespace-pre-wrap break-words mt-1">{s?.content || <span className="text-textMuted">Không có nội dung</span>}</p>
    </div>
  )
}

function Related({ id }: { id: string }) {
  const q = useInfiniteQuery({
    queryKey: ['admin-report-related', id],
    queryFn: ({ pageParam }) => adminReportApi.related(id, pageParam),
    initialPageParam: null as string | number | null,
    getNextPageParam: (p) => (p.pagination?.has_next ? p.pagination.after : null),
  })
  const items = q.data?.pages.flatMap((p) => p.items ?? []) ?? []
  if (q.isError) return <ErrorBox error={q.error} onRetry={() => q.refetch()} />
  if (!items.length) return null
  return (
    <section className="space-y-2">
      <h2 className="section-title">Báo cáo khác về cùng đối tượng</h2>
      <div className="card !p-0 divide-y divide-border">{items.map((r) => <ReportRow key={r.id} r={r} />)}</div>
      {q.hasNextPage && <button className="btn-ghost w-full" disabled={q.isFetchingNextPage} onClick={() => q.fetchNextPage()}>Xem thêm</button>}
    </section>
  )
}

function Detail({ id }: { id: string }) {
  const q = useQuery({ queryKey: ['admin-report', id], queryFn: () => adminReportApi.detail(id), staleTime: 0 })
  const [reversing, setReversing] = useState(false)
  if (q.isPending) return <CardSkeleton />
  if (q.isError) return <ErrorBox error={q.error} onRetry={() => q.refetch()} />
  const d = q.data
  const r = d.report
  const history = d.history ?? []
  const target = r.target_type === 'POST' ? `/posts/${r.target_id}` : r.target_type === 'USER' ? `/users/${r.target_id}` : null
  const same = d.snapshot?.content === d.current?.content
  // Cảnh cáo không hoàn tác được qua API này
  const canReverse = d.active_action_id != null && history.find((h) => h.id === d.active_action_id)?.type !== 'WARN_ACCOUNT'
  return (
    <>
      <PageHeader title={`${TARGETS[r.target_type] ?? 'Đối tượng'} bị báo cáo`} desc={`Gửi lúc ${viDateTime(r.created_at)}${d.reporter ? ` bởi ${d.reporter.full_name}` : ''}`} />
      <section className="card space-y-4">
        <div className="flex flex-wrap gap-2">
          <Badge tone="danger">{VIOLATIONS[r.violation_type] ?? r.violation_type}</Badge>
          <Badge tone={r.status === 'PENDING' ? 'primary' : 'muted'}>{r.status === 'PENDING' ? 'Chờ xử lý' : (r.outcome && OUTCOMES[r.outcome]) || 'Đã đóng'}</Badge>
          <Badge tone="muted">{TARGET_STATES[r.target_state] ?? r.target_state}</Badge>
        </div>
        {d.description && <div><h3 className="text-xs font-semibold text-textMuted">Người báo cáo viết</h3><p className="text-sm whitespace-pre-wrap break-words mt-1">{d.description}</p></div>}
        <div className={`grid gap-4 ${same ? '' : 'sm:grid-cols-2'}`}>
          <Snapshot title={same ? 'Nội dung bị báo cáo' : 'Nội dung lúc bị báo cáo'} s={d.snapshot} />
          {!same && <Snapshot title="Nội dung hiện tại" s={d.current} />}
        </div>
        {(target || d.has_evidence) && (
          <div className="flex flex-wrap items-center gap-2">
            {target && r.target_state !== 'UNAVAILABLE' && <Link className="btn-ghost" to={target}>{r.target_type === 'USER' ? 'Mở trang cá nhân' : 'Mở bài viết'}</Link>}
            {d.has_evidence && <Evidence id={id} />}
          </div>
        )}
      </section>

      {r.status === 'PENDING' ? (
        <ResolveForm detail={d} id={id} />
      ) : (
        <section className="card space-y-2 text-sm">
          <h2 className="section-title">Kết quả</h2>
          <p className="whitespace-pre-wrap break-words">{d.resolution_note || 'Không có ghi chú.'}</p>
          <p className="text-xs text-textMuted">{[d.reviewer?.full_name, d.reviewed_at && viDateTime(d.reviewed_at)].filter(Boolean).join(' · ')}</p>
        </section>
      )}

      {(history.length > 0 || canReverse) && (
        <section className="card space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="section-title">Lịch sử xử lý</h2>
            {canReverse && <button className="btn-ghost" onClick={() => setReversing(true)}><Undo2 size={16} /> Hoàn tác</button>}
          </div>
          {d.suspended_until && <p className="text-sm">Đình chỉ tới {viDateTime(d.suspended_until)}</p>}
          <ul className="divide-y divide-border">
            {history.map((h) => (
              <li key={h.id} className="py-2 text-sm">
                <span className="font-semibold">{HISTORY[h.type] ?? h.type}</span>
                {h.id === d.active_action_id && <span className="ml-2"><Badge tone="primary">Đang áp dụng</Badge></span>}
                {h.reason && <p className="break-words">{h.reason}</p>}
                <p className="text-xs text-textMuted">{[h.admin?.full_name, viDateTime(h.created_at)].filter(Boolean).join(' · ')}</p>
              </li>
            ))}
          </ul>
        </section>
      )}
      <Related id={id} />
      {reversing && canReverse && <ReverseDialog detail={d} id={id} onClose={() => setReversing(false)} />}
    </>
  )
}

export default function AdminReportDetailPage() {
  const { id = '' } = useParams()
  return (
    <>
      <Link to="/admin/reports" className="inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline"><ArrowLeft size={16} /> Tất cả báo cáo</Link>
      {/* key: sang báo cáo khác thì biểu mẫu phải trống lại */}
      <Detail key={id} id={id} />
    </>
  )
}
