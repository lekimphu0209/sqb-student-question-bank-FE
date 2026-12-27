import { useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CalendarDays, Lock, Plus, RefreshCw, Trash2 } from 'lucide-react'
import { adminSemesterApi, subjectApi } from '@/api/endpoints'
import type { Semester } from '@/api/types'
import { Badge, CardSkeleton, ConfirmModal, EmptyState, ErrorBox, Modal, PageHeader } from '@/components/ui'
import { toast } from '@/lib/toast'

const KEY = ['admin-semesters']
const viDate = (iso: string) => iso.slice(0, 10).split('-').reverse().join('/')

type Action = 'activate' | 'finalize' | 'close' | 'remove'
const DONE: Record<Action, string> = {
  activate: 'Đã mở học kỳ',
  finalize: 'Đã chốt học kỳ',
  close: 'Đã đóng học kỳ',
  remove: 'Đã xoá học kỳ',
}

// API chốt và đóng không nhận mã học kỳ mà tác động lên học kỳ đang mở ở máy chủ. Kiểm tra lại ngay trước
// khi gọi để không chốt nhầm khi người khác vừa đổi học kỳ.
async function assertStillActive(s: Semester) {
  const now = (await adminSemesterApi.list()).find((x) => x.active)
  if (now?.semester_id !== s.semester_id) throw new Error('Học kỳ đang mở đã thay đổi. Đóng hộp này để xem danh sách mới.')
}

const RUN: Record<Action, (s: Semester) => Promise<unknown>> = {
  activate: (s) => adminSemesterApi.activate(s.semester_id),
  finalize: async (s) => {
    await assertStillActive(s)
    return adminSemesterApi.finalize()
  },
  close: async (s) => {
    await assertStillActive(s)
    return adminSemesterApi.deactivateAll()
  },
  remove: (s) => adminSemesterApi.remove(s.semester_id),
}

function ActionDialog({ action, semester, onClose }: { action: Action; semester: Semester; onClose: () => void }) {
  const qc = useQueryClient()
  const run = useMutation({
    mutationFn: () => RUN[action](semester),
    onSuccess: () => {
      toast(DONE[action], 'success')
      onClose()
    },
    onSettled: () => qc.invalidateQueries({ queryKey: action === 'finalize' ? undefined : KEY }),
  })
  const common = { onConfirm: () => run.mutate(), onClose, pending: run.isPending, error: run.error }
  const name = <b>{semester.name}</b>
  if (action === 'finalize')
    return (
      <ConfirmModal {...common} title="Chốt học kỳ?" confirmLabel="Chốt học kỳ" typeToConfirm={semester.name}>
        <p>Chốt {name} là thao tác <b>không hoàn tác được</b>. Hệ thống sẽ:</p>
        <ul className="list-disc pl-5 space-y-1">
          <li>khoá điểm và tổng kết minigame của học kỳ;</li>
          <li>chuyển câu hỏi sang kho lưu trữ;</li>
          <li>vinh danh thủ khoa, trao xu và huy hiệu.</li>
        </ul>
      </ConfirmModal>
    )
  if (action === 'remove')
    return (
      <ConfirmModal {...common} title="Xoá học kỳ?" confirmLabel="Xoá vĩnh viễn">
        <p>{name} sẽ bị xoá vĩnh viễn, không khôi phục được. Học kỳ đã có lớp học phần thì hệ thống sẽ từ chối xoá.</p>
      </ConfirmModal>
    )
  if (action === 'close')
    return (
      <ConfirmModal {...common} title="Đóng học kỳ?" confirmLabel="Đóng học kỳ">
        <p>{name} đã chốt nên sau khi đóng sẽ <b>không mở lại được</b>. Cho tới khi mở học kỳ mới, sinh viên không đề xuất được câu hỏi.</p>
      </ConfirmModal>
    )
  return (
    <ConfirmModal {...common} title="Mở học kỳ?" confirmLabel="Mở học kỳ" danger={false}>
      <p>{name} sẽ trở thành học kỳ hiện hành. Muốn đóng lại thì phải chốt học kỳ trước.</p>
    </ConfirmModal>
  )
}

function CreateDialog({ onClose }: { onClose: () => void }) {
  const qc = useQueryClient()
  const [name, setName] = useState('')
  const [date, setDate] = useState('')
  const create = useMutation({
    mutationFn: () => adminSemesterApi.create({ name: name.trim(), start_date: date || undefined }),
    onSuccess: () => {
      toast('Đã tạo học kỳ', 'success')
      qc.invalidateQueries({ queryKey: KEY })
      onClose()
    },
  })
  return (
    <Modal open onClose={onClose} title="Tạo học kỳ">
      <form className="space-y-3" onSubmit={(e: FormEvent) => { e.preventDefault(); create.mutate() }}>
        <label className="block"><span className="label">Tên học kỳ</span>
          <input className="input" autoFocus maxLength={100} placeholder="VD: Học kỳ 2026.2" value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <label className="block"><span className="label">Ngày khai giảng (tuỳ chọn)</span>
          <input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </label>
        {create.isError && <p className="error-text" role="alert">{create.error.message}</p>}
        <button className="btn-primary w-full" disabled={!name.trim() || create.isPending}>{create.isPending ? 'Đang tạo...' : 'Tạo học kỳ'}</button>
      </form>
    </Modal>
  )
}

function StartDateDialog({ semester, onClose }: { semester: Semester; onClose: () => void }) {
  const qc = useQueryClient()
  const [date, setDate] = useState(semester.start_date?.slice(0, 10) ?? '')
  const save = useMutation({
    mutationFn: () => adminSemesterApi.setStartDate(semester.semester_id, date),
    onSuccess: () => {
      toast('Đã lưu ngày khai giảng', 'success')
      qc.invalidateQueries({ queryKey: KEY })
      onClose()
    },
  })
  return (
    <Modal open onClose={onClose} title="Ngày khai giảng">
      <form className="space-y-3" onSubmit={(e: FormEvent) => { e.preventDefault(); save.mutate() }}>
        <label className="block"><span className="label">{semester.name}</span>
          <input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </label>
        {save.isError && <p className="error-text" role="alert">{save.error.message}</p>}
        <button className="btn-primary w-full" disabled={!date || save.isPending}>{save.isPending ? 'Đang lưu...' : 'Lưu'}</button>
      </form>
    </Modal>
  )
}

function RebuildLeaderboard({ hasActive }: { hasActive: boolean }) {
  const qc = useQueryClient()
  const [subjectId, setSubjectId] = useState('')
  const subjects = useQuery({ queryKey: ['subjects'], queryFn: subjectApi.all })
  const rebuild = useMutation({
    mutationFn: () =>
      adminSemesterApi.rebuildLeaderboard(subjectId ? { type: 'SUBJECT', subject_id: Number(subjectId) } : { type: 'SEMESTER' }),
    onSuccess: () => {
      toast('Đã dựng lại bảng xếp hạng', 'success')
      qc.invalidateQueries({ queryKey: ['leaderboard'] })
    },
  })
  return (
    <section className="card space-y-3">
      <div>
        <h2 className="section-title">Dựng lại bảng xếp hạng</h2>
        <p className="text-sm text-textMuted mt-1">Tính lại toàn bộ điểm từ dữ liệu gốc. Dùng khi thứ hạng hiển thị sai.</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <select className="input flex-1 min-w-[180px]" aria-label="Phạm vi bảng xếp hạng" value={subjectId} onChange={(e) => setSubjectId(e.target.value)}>
          <option value="">Cả học kỳ</option>
          {subjects.data?.map((s) => <option key={s.subject_id} value={s.subject_id}>{s.code} · {s.name}</option>)}
        </select>
        <button className="btn-ghost" disabled={!hasActive || rebuild.isPending} onClick={() => rebuild.mutate()}>
          <RefreshCw size={16} className={rebuild.isPending ? 'animate-spin' : ''} /> {rebuild.isPending ? 'Đang tính...' : 'Dựng lại'}
        </button>
      </div>
      {!hasActive && <p className="text-sm text-textMuted">Cần có học kỳ đang mở để dựng lại.</p>}
      {rebuild.isError && <p className="error-text" role="alert">{rebuild.error.message}</p>}
    </section>
  )
}

export default function AdminSemestersPage() {
  const q = useQuery({ queryKey: KEY, queryFn: adminSemesterApi.list })
  const [creating, setCreating] = useState(false)
  const [dating, setDating] = useState<Semester | null>(null)
  const [ask, setAsk] = useState<{ action: Action; semester: Semester } | null>(null)
  const active = q.data?.find((s) => s.active)

  return (
    <>
      <PageHeader title="Học kỳ" desc="Mỗi lúc chỉ có một học kỳ mở. Muốn sang học kỳ mới: chốt, đóng, rồi mở học kỳ tiếp theo.">
        <button className="btn-primary" onClick={() => setCreating(true)}><Plus size={16} /> Tạo học kỳ</button>
      </PageHeader>
      {q.isPending && <CardSkeleton />}
      {q.isError && <ErrorBox error={q.error} onRetry={() => q.refetch()} />}
      {q.isSuccess && q.data.length === 0 && <EmptyState>Chưa có học kỳ nào.</EmptyState>}
      {!!q.data?.length && (
        <ul className="card !p-0 divide-y divide-border">
          {q.data.map((s) => (
            <li key={s.semester_id} className="px-4 py-3 flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold break-words min-w-0">{s.name}</span>
                  {s.active && <Badge tone="success">Đang mở</Badge>}
                  {s.is_finalize && <Badge tone="muted">Đã chốt</Badge>}
                </div>
                <p className="text-xs text-textMuted mt-0.5">{s.start_date ? `Khai giảng ${viDate(s.start_date)}` : 'Chưa có ngày khai giảng'}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button className="btn-ghost" onClick={() => setDating(s)}><CalendarDays size={16} /> Khai giảng</button>
                {!s.active && !s.is_finalize && (
                  <button className="btn-primary" disabled={!!active} title={active ? `Đang mở ${active.name}` : undefined} onClick={() => setAsk({ action: 'activate', semester: s })}>Mở</button>
                )}
                {s.active && !s.is_finalize && (
                  <button className="btn-ghost text-danger" onClick={() => setAsk({ action: 'finalize', semester: s })}><Lock size={16} /> Chốt học kỳ</button>
                )}
                {s.active && s.is_finalize && (
                  <button className="btn-primary" onClick={() => setAsk({ action: 'close', semester: s })}>Đóng học kỳ</button>
                )}
                {!s.active && (
                  <button className="btn-ghost text-danger" aria-label={`Xoá ${s.name}`} onClick={() => setAsk({ action: 'remove', semester: s })}><Trash2 size={16} /></button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
      <RebuildLeaderboard hasActive={!!active} />
      {creating && <CreateDialog onClose={() => setCreating(false)} />}
      {dating && <StartDateDialog semester={dating} onClose={() => setDating(null)} />}
      {ask && <ActionDialog {...ask} onClose={() => setAsk(null)} />}
    </>
  )
}
