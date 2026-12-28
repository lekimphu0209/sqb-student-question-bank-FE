import { useEffect, useState, type FormEvent } from 'react'
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Pencil, Plus, UserMinus, UserPlus } from 'lucide-react'
import { adminBadgeApi, subjectApi } from '@/api/endpoints'
import type { AdminBadge, BadgeAccount, BadgeBody, BadgeCriteria, BadgeTier, BadgeTrigger } from '@/api/types'
import { Avatar, Badge, BadgeIcon, CardSkeleton, ConfirmModal, EmptyState, ErrorBox, Modal, PageHeader, Spinner, Tabs } from '@/components/ui'
import { toast } from '@/lib/toast'

const KEY = ['admin-badges']
const MAX_PICK = 100 // giới hạn user_ids mỗi lần gọi của backend

const TIERS: Record<BadgeTier, string> = { BRONZE: 'Đồng', SILVER: 'Bạc', GOLD: 'Vàng', PLATINUM: 'Bạch kim' }
const TRIGGERS: Record<BadgeTrigger, string> = {
  APPROVED_QUESTIONS: 'Số câu hỏi được duyệt',
  PROPOSED_QUESTIONS: 'Số câu hỏi đề xuất',
  REVIEWED_SESSIONS: 'Số phiên đã duyệt',
  ACCEPTED_FRIENDS: 'Số bạn bè',
  PUBLIC_POINTS: 'Điểm công khai',
  STUDY_STREAK: 'Chuỗi ngày học liên tiếp',
  LEADERBOARD_RANK: 'Thứ hạng học kỳ',
  MANUAL_GRANT: 'Quản trị viên trao tay',
}
const ROLES = { ALL: 'Mọi người', STUDENT: 'Sinh viên', LECTURER: 'Giảng viên', ADMIN: 'Quản trị viên' } as const

function describe(b: AdminBadge): string {
  const c = b.criteria
  switch (c?.type) {
    case 'COUNTER_THRESHOLD':
      return `${TRIGGERS[b.badge_trigger_event]} từ ${c.threshold}${c.target_role && c.target_role !== 'ALL' ? `, chỉ ${ROLES[c.target_role].toLowerCase()}` : ''}`
    case 'STREAK': return `Học liên tiếp ${c.streak_days} ngày`
    case 'SUBJECT_MASTERY': return `${c.approved_questions_count} câu được duyệt${c.subject_code ? ` môn ${c.subject_code}` : ' trong một môn'}`
    case 'LEADERBOARD_RANK': return `Top ${c.target_rank} bảng xếp hạng ${c.period === 'SUBJECT' ? 'môn học' : 'học kỳ'}`
    default: return TRIGGERS[b.badge_trigger_event] ?? ''
  }
}

function BadgeForm({ badge, onClose }: { badge: AdminBadge | null; onClose: () => void }) {
  const qc = useQueryClient()
  const c = badge?.criteria
  const [name, setName] = useState(badge?.name ?? '')
  const [description, setDescription] = useState(badge?.description ?? '')
  const [icon, setIcon] = useState(badge?.icon_url ?? '')
  const [tier, setTier] = useState<BadgeTier>(badge?.badge_tier ?? 'BRONZE')
  const [trigger, setTrigger] = useState<BadgeTrigger>(badge?.badge_trigger_event ?? 'APPROVED_QUESTIONS')
  const [amount, setAmount] = useState(() => {
    if (c?.type === 'COUNTER_THRESHOLD') return String(c.threshold)
    if (c?.type === 'STREAK') return String(c.streak_days)
    if (c?.type === 'SUBJECT_MASTERY') return String(c.approved_questions_count)
    if (c?.type === 'LEADERBOARD_RANK') return String(c.target_rank)
    return ''
  })
  const [role, setRole] = useState(c?.type === 'COUNTER_THRESHOLD' ? (c.target_role ?? 'ALL') : 'ALL')
  const [subjectId, setSubjectId] = useState(c?.type === 'SUBJECT_MASTERY' ? String(c.subject_id) : '')
  const [note, setNote] = useState(c?.type === 'MANUAL_GRANT' ? (c.description ?? '') : '')
  const perSubject = trigger === 'APPROVED_QUESTIONS'
  const subjects = useQuery({ queryKey: ['subjects'], queryFn: subjectApi.all, enabled: perSubject })

  function criteria(): BadgeCriteria {
    if (trigger === 'MANUAL_GRANT') return { type: 'MANUAL_GRANT', description: note.trim() || undefined }
    const n = Number(amount)
    if (!Number.isInteger(n) || n < 1) throw new Error('Mức cần đạt phải là số nguyên từ 1 trở lên.')
    if (trigger === 'STUDY_STREAK') return { type: 'STREAK', streak_days: n }
    if (trigger === 'LEADERBOARD_RANK') {
      if (n > 10) throw new Error('Thứ hạng phải từ 1 đến 10.')
      return { type: 'LEADERBOARD_RANK', target_rank: n, period: c?.type === 'LEADERBOARD_RANK' ? c.period : 'SEMESTER' }
    }
    if (perSubject && subjectId) return { type: 'SUBJECT_MASTERY', subject_id: Number(subjectId), approved_questions_count: n }
    return { type: 'COUNTER_THRESHOLD', threshold: n, target_role: role }
  }

  const save = useMutation({
    mutationFn: async () => {
      const url = icon.trim()
      if (url && !/^(https?:\/\/|\/)/i.test(url)) throw new Error('Đường dẫn ảnh phải bắt đầu bằng https:// hoặc /.')
      const body: BadgeBody = {
        name: name.trim(),
        description: description.trim(),
        badge_tier: tier,
        badge_trigger_event: trigger,
        criteria: criteria(),
        // Khi sửa thì gửi cả chuỗi rỗng để xoá được ảnh cũ
        icon_url: url || (badge?.icon_url ? '' : undefined),
      }
      return badge ? adminBadgeApi.update(badge.badge_id, body) : adminBadgeApi.create(body)
    },
    onSuccess: () => {
      toast(badge ? 'Đã lưu huy hiệu' : 'Đã tạo huy hiệu', 'success')
      qc.invalidateQueries({ queryKey: KEY })
      onClose()
    },
  })

  const amountLabel = trigger === 'STUDY_STREAK' ? 'Số ngày' : trigger === 'LEADERBOARD_RANK' ? 'Lọt vào top (1–10)' : 'Mức cần đạt'
  return (
    <Modal open onClose={onClose} title={badge ? 'Sửa huy hiệu' : 'Tạo huy hiệu'}>
      <form className="space-y-3" noValidate onSubmit={(e: FormEvent) => { e.preventDefault(); save.mutate() }}>
        <label className="block"><span className="label">Tên huy hiệu</span>
          <input className="input" autoFocus maxLength={100} value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <label className="block"><span className="label">Mô tả</span>
          <textarea className="input min-h-[64px]" maxLength={500} value={description} onChange={(e) => setDescription(e.target.value)} />
        </label>
        <label className="block"><span className="label">Cấp bậc</span>
          <select className="input" value={tier} onChange={(e) => setTier(e.target.value as BadgeTier)}>
            {Object.entries(TIERS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </label>
        <label className="block"><span className="label">Xét theo</span>
          <select className="input" value={trigger} onChange={(e) => setTrigger(e.target.value as BadgeTrigger)}>
            {Object.entries(TRIGGERS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </label>
        {trigger === 'MANUAL_GRANT' ? (
          <label className="block"><span className="label">Ghi chú tiêu chí (tuỳ chọn)</span>
            <input className="input" value={note} onChange={(e) => setNote(e.target.value)} />
          </label>
        ) : (
          <label className="block"><span className="label">{amountLabel}</span>
            <input className="input" type="number" inputMode="numeric" min={1} max={trigger === 'LEADERBOARD_RANK' ? 10 : undefined} value={amount} onChange={(e) => setAmount(e.target.value)} />
          </label>
        )}
        {perSubject && (
          <label className="block"><span className="label">Môn học</span>
            <select className="input" value={subjectId} onChange={(e) => setSubjectId(e.target.value)}>
              <option value="">Mọi môn</option>
              {subjectId && !subjects.data && <option value={subjectId}>Đang tải...</option>}
              {subjects.data?.map((s) => <option key={s.subject_id} value={s.subject_id}>{s.code} · {s.name}</option>)}
            </select>
          </label>
        )}
        {!['MANUAL_GRANT', 'STUDY_STREAK', 'LEADERBOARD_RANK'].includes(trigger) && !(perSubject && subjectId) && (
          <label className="block"><span className="label">Áp dụng cho</span>
            <select className="input" value={role} onChange={(e) => setRole(e.target.value as typeof role)}>
              {Object.entries(ROLES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </label>
        )}
        <label className="block"><span className="label">Đường dẫn ảnh (tuỳ chọn)</span>
          <input className="input" value={icon} onChange={(e) => setIcon(e.target.value)} />
        </label>
        {save.isError && <p className="error-text" role="alert">{save.error.message}</p>}
        <button className="btn-primary w-full" disabled={!name.trim() || save.isPending}>{save.isPending ? 'Đang lưu...' : badge ? 'Lưu' : 'Tạo huy hiệu'}</button>
      </form>
    </Modal>
  )
}

function useDebounced(value: string, ms = 300) {
  const [v, setV] = useState(value)
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms)
    return () => clearTimeout(t)
  }, [value, ms])
  return v
}

function AccountsDialog({ badge, startRevoke, onClose }: { badge: AdminBadge; startRevoke: boolean; onClose: () => void }) {
  const qc = useQueryClient()
  const [revoking, setRevoking] = useState(startRevoke)
  const [query, setQuery] = useState('')
  const [picked, setPicked] = useState<Map<number, BadgeAccount>>(new Map())
  const [reason, setReason] = useState('')
  const [confirming, setConfirming] = useState(false)
  const search = useDebounced(query.trim())
  const q = useInfiniteQuery({
    queryKey: ['admin-badge-accounts', badge.badge_id, revoking, search],
    queryFn: ({ pageParam }) => adminBadgeApi.accounts(badge.badge_id, revoking, search, pageParam),
    initialPageParam: null as string | number | null,
    getNextPageParam: (p) => (p.pagination?.has_next ? p.pagination.after : null),
  })
  const accounts = q.data?.pages.flatMap((p) => p.items ?? []) ?? []
  const ids = [...picked.keys()]
  const run = useMutation({
    mutationFn: () => (revoking ? adminBadgeApi.revoke(badge.badge_id, ids) : adminBadgeApi.grant(badge.badge_id, ids, reason.trim() || undefined)),
    onSuccess: () => {
      toast(revoking ? `Đã thu hồi huy hiệu của ${ids.length} người` : `Đã trao huy hiệu cho ${ids.length} người`, 'success')
      setPicked(new Map())
      setReason('')
      setConfirming(false)
      qc.invalidateQueries({ queryKey: KEY })
      qc.invalidateQueries({ queryKey: ['admin-badge-accounts', badge.badge_id] })
    },
  })
  function toggle(a: BadgeAccount) {
    setPicked((m) => {
      const next = new Map(m)
      if (!next.delete(a.user_id) && next.size < MAX_PICK) next.set(a.user_id, a)
      return next
    })
  }

  if (confirming) {
    const names = [...picked.values()].map((a) => a.full_name)
    return (
      <ConfirmModal title="Thu hồi huy hiệu?" confirmLabel={`Thu hồi của ${ids.length} người`} onConfirm={() => run.mutate()} onClose={() => { run.reset(); setConfirming(false) }} pending={run.isPending} error={run.error}>
        <p>Thu hồi <b>{badge.name}</b> của {names.slice(0, 5).join(', ')}{names.length > 5 ? ` và ${names.length - 5} người khác` : ''}.</p>
        <p>Người bị thu hồi sẽ nhận thông báo. Thao tác này <b>không hoàn tác được</b>; muốn trả lại thì phải trao huy hiệu lần nữa.</p>
      </ConfirmModal>
    )
  }

  return (
    <Modal open onClose={onClose} title={badge.name}>
      <Tabs
        tabs={[...(badge.active ? [{ key: 'grant', label: 'Trao' }] : []), { key: 'revoke', label: 'Thu hồi' }]}
        active={revoking ? 'revoke' : 'grant'}
        onChange={(k) => { setRevoking(k === 'revoke'); setPicked(new Map()); run.reset() }}
      />
      <input className="input" type="search" maxLength={100} aria-label="Tìm tài khoản" placeholder={revoking ? 'Tìm người đang giữ huy hiệu' : 'Tìm người để trao, theo tên hoặc email'} value={query} onChange={(e) => setQuery(e.target.value)} />
      <div className="h-64 overflow-y-auto fb-scroll rounded-lg border border-border">
        {q.isPending && <Spinner />}
        {q.isError && <div className="p-2"><ErrorBox error={q.error} onRetry={() => q.refetch()} /></div>}
        {q.isSuccess && accounts.length === 0 && (
          <p className="py-10 text-center text-sm text-textMuted">{search ? 'Không tìm thấy tài khoản nào.' : revoking ? 'Chưa có ai giữ huy hiệu này.' : 'Không còn ai để trao.'}</p>
        )}
        {accounts.map((a) => (
          <label key={a.user_id} className="flex items-center gap-3 px-3 py-2 cursor-pointer hover:bg-hoverBg">
            <input type="checkbox" className="h-4 w-4 shrink-0" checked={picked.has(a.user_id)} disabled={!picked.has(a.user_id) && picked.size >= MAX_PICK} onChange={() => toggle(a)} />
            <Avatar name={a.full_name} size={32} />
            <span className="min-w-0">
              <span className="block text-sm font-semibold truncate">{a.full_name}</span>
              <span className="block text-xs text-textMuted truncate">{a.email}</span>
            </span>
          </label>
        ))}
        {q.hasNextPage && (
          <button className="btn-text w-full" disabled={q.isFetchingNextPage} onClick={() => q.fetchNextPage()}>{q.isFetchingNextPage ? 'Đang tải...' : 'Xem thêm'}</button>
        )}
      </div>
      {!revoking && (
        <input className="input" maxLength={255} aria-label="Lý do trao" placeholder="Lý do trao (tuỳ chọn)" value={reason} onChange={(e) => setReason(e.target.value)} />
      )}
      {picked.size >= MAX_PICK && <p className="text-xs text-textMuted">Mỗi lần chọn tối đa {MAX_PICK} người.</p>}
      {run.isError && <p className="error-text" role="alert">{run.error.message}</p>}
      <button
        className={`w-full ${revoking ? 'btn bg-dangerSolid text-white hover:opacity-90' : 'btn-primary'}`}
        disabled={!ids.length || run.isPending}
        onClick={() => (revoking ? setConfirming(true) : run.mutate())}
      >
        {run.isPending ? 'Đang xử lý...' : revoking ? `Thu hồi (${ids.length})` : `Trao huy hiệu (${ids.length})`}
      </button>
    </Modal>
  )
}

function DisableDialog({ badge, onClose }: { badge: AdminBadge; onClose: () => void }) {
  const qc = useQueryClient()
  const run = useMutation({
    mutationFn: () => adminBadgeApi.disable(badge.badge_id),
    onSuccess: () => {
      toast('Đã vô hiệu hoá huy hiệu', 'success')
      qc.invalidateQueries({ queryKey: KEY })
      onClose()
    },
  })
  return (
    <ConfirmModal title="Vô hiệu hoá huy hiệu?" confirmLabel="Vô hiệu hoá" onConfirm={() => run.mutate()} onClose={onClose} pending={run.isPending} error={run.error}>
      <p>Không ai nhận thêm được <b>{badge.name}</b>. Người đã có vẫn giữ huy hiệu, và bạn có thể bật lại sau.</p>
    </ConfirmModal>
  )
}

export default function AdminBadgesPage() {
  const qc = useQueryClient()
  const q = useQuery({ queryKey: KEY, queryFn: adminBadgeApi.list })
  const [form, setForm] = useState<{ badge: AdminBadge | null } | null>(null)
  const [accounts, setAccounts] = useState<{ badge: AdminBadge; revoke: boolean } | null>(null)
  const [disabling, setDisabling] = useState<AdminBadge | null>(null)
  const enable = useMutation({
    mutationFn: (id: number) => adminBadgeApi.update(id, { active: true }),
    onSuccess: () => {
      toast('Đã bật lại huy hiệu', 'success')
      qc.invalidateQueries({ queryKey: KEY })
    },
    onError: (e: Error) => toast(e.message, 'error'),
  })
  return (
    <>
      <PageHeader title="Huy hiệu" desc="Hệ thống tự trao khi đạt tiêu chí. Bạn cũng có thể trao tay mọi huy hiệu đang bật.">
        <button className="btn-primary" onClick={() => setForm({ badge: null })}><Plus size={16} /> Tạo huy hiệu</button>
      </PageHeader>
      {q.isPending && <CardSkeleton />}
      {q.isError && <ErrorBox error={q.error} onRetry={() => q.refetch()} />}
      {q.isSuccess && q.data.length === 0 && <EmptyState>Chưa có huy hiệu nào.</EmptyState>}
      {!!q.data?.length && (
        <ul className="card !p-0 divide-y divide-border">
          {q.data.map((b) => (
            <li key={b.badge_id} className="px-4 py-3 flex flex-wrap items-center gap-3">
              <div className={`flex items-center gap-3 flex-1 min-w-[240px] ${b.active ? '' : 'opacity-60'}`}>
                <div className="shrink-0"><BadgeIcon src={b.icon_url} name={b.name} size={48} /></div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold break-words min-w-0">{b.name}</span>
                    <Badge tone="muted">{TIERS[b.badge_tier] ?? b.badge_tier}</Badge>
                    {!b.active && <Badge tone="danger">Đã tắt</Badge>}
                  </div>
                  <p className="text-xs text-textMuted mt-0.5">{describe(b)} · {b.total_earned_users} người đã có</p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                {b.active && <button className="btn-ghost" onClick={() => setAccounts({ badge: b, revoke: false })}><UserPlus size={16} /> Trao</button>}
                <button className="btn-ghost" onClick={() => setAccounts({ badge: b, revoke: true })}><UserMinus size={16} /> Thu hồi</button>
                <button className="btn-ghost" aria-label={`Sửa ${b.name}`} onClick={() => setForm({ badge: b })}><Pencil size={16} /></button>
                {b.active
                  ? <button className="btn-ghost text-danger" onClick={() => setDisabling(b)}>Tắt</button>
                  : <button className="btn-ghost" disabled={enable.isPending} onClick={() => enable.mutate(b.badge_id)}>Bật lại</button>}
              </div>
            </li>
          ))}
        </ul>
      )}
      {form && <BadgeForm badge={form.badge} onClose={() => setForm(null)} />}
      {accounts && <AccountsDialog badge={accounts.badge} startRevoke={accounts.revoke} onClose={() => setAccounts(null)} />}
      {disabling && <DisableDialog badge={disabling} onClose={() => setDisabling(null)} />}
    </>
  )
}
