import FilePicker from '@/components/FilePicker'
import { useRef, useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { adminClassApi, classApi, subjectApi } from '@/api/endpoints'
import type { ClassImportResult } from '@/api/types'
import IssuedCredentials, { LeaveGuard } from '@/components/IssuedCredentials'
import { CardSkeleton, ErrorBox, PageHeader } from '@/components/ui'
import { toast } from '@/lib/toast'

function ImportClass() {
  const qc = useQueryClient()
  const input = useRef<HTMLInputElement>(null)
  const [file, setFile] = useState<File | null>(null)
  const [lecturer, setLecturer] = useState('')
  const [result, setResult] = useState<ClassImportResult | null>(null)
  const [unsaved, setUnsaved] = useState(false)
  const lecturers = useQuery({ queryKey: ['lecturer-list'], queryFn: classApi.lecturers })
  const list = Array.isArray(lecturers.data) ? lecturers.data : (lecturers.data?.items ?? [])
  const run = useMutation({
    mutationFn: async () => {
      if (!file || !/\.xlsx?$/i.test(file.name)) throw new Error('Chỉ nhận tệp Excel .xlsx hoặc .xls.')
      const r = await adminClassApi.importExcel(file, lecturer ? Number(lecturer) : undefined)
      setResult(r)
      setUnsaved(!!r.credentials?.length)
    },
    onSuccess: () => {
      setFile(null)
      qc.invalidateQueries({ queryKey: ['lecturer-classes'] })
      qc.invalidateQueries({ queryKey: ['class-students'] })
    },
    // Chọn lại cùng tệp sau khi sửa vẫn phải nhận: trình duyệt không cho đọc tệp đã đổi nội dung
    onSettled: () => {
      if (input.current) input.current.value = ''
      setFile(null)
    },
  })

  if (result) {
    const stats: [string, number][] = [
      ['Sinh viên trong tệp', result.total_rows_in_file],
      ['Mới vào lớp', result.new_enrollments],
      ['Đã ở trong lớp', result.already_enrolled_count],
      ['Tài khoản mới', result.new_users_created],
      ['Tài khoản có sẵn', result.existing_users_found],
    ]
    return (
      <section className="card space-y-3">
        <LeaveGuard active={unsaved} />
        <div>
          <h2 className="section-title">Đã nhập lớp {result.class_code}</h2>
          <p className="text-sm text-textMuted mt-1 break-words">{result.subject_code} · {result.subject_name} · {result.semester_name}</p>
        </div>
        <dl className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          {stats.map(([k, v]) => (
            <div key={k}><dt className="text-xs text-textMuted">{k}</dt><dd className="text-lg font-bold">{v}</dd></div>
          ))}
        </dl>
        {!!result.credentials?.length && <IssuedCredentials items={result.credentials} onSaved={() => setUnsaved(false)} />}
        <button className="btn-ghost w-full" disabled={unsaved} onClick={() => setResult(null)}>
          {unsaved ? 'Chép hoặc tải mật khẩu tạm để nhập tiếp' : 'Nhập lớp khác'}
        </button>
      </section>
    )
  }

  return (
    <section className="card space-y-3">
      <LeaveGuard active={run.isPending} />
      <div>
        <h2 className="section-title">Nhập lớp từ Excel</h2>
        <p className="text-sm text-textMuted mt-1">Hệ thống đọc mã lớp, mã môn và danh sách sinh viên từ bảng điểm danh, tự tạo tài khoản còn thiếu và ghi danh vào học kỳ đang mở.</p>
      </div>
      <label className="block"><span className="label">Tệp điểm danh (.xlsx, .xls)</span>
        <FilePicker ref={input} accept=".xlsx,.xls" fileName={file?.name} onChange={(e) => { run.reset(); setFile(e.target.files?.[0] ?? null) }} />
      </label>
      <label className="block"><span className="label">Giảng viên phụ trách (tuỳ chọn)</span>
        <select className="input" value={lecturer} onChange={(e) => setLecturer(e.target.value)}>
          <option value="">Không chỉ định</option>
          {list.map((l) => <option key={l.id} value={l.id}>{l.full_name} · {l.student_lecturer_code}</option>)}
        </select>
      </label>
      {lecturers.isError && <p className="error-text">Không tải được danh sách giảng viên.</p>}
      {run.isError && <p className="error-text" role="alert">{run.error.message}</p>}
      <button className="btn-primary w-full" disabled={!file || run.isPending} onClick={() => run.mutate()}>
        {run.isPending ? 'Đang nhập...' : 'Nhập lớp'}
      </button>
    </section>
  )
}

function Subjects() {
  const qc = useQueryClient()
  const [code, setCode] = useState('')
  const [name, setName] = useState('')
  const [filter, setFilter] = useState('')
  const q = useQuery({ queryKey: ['subjects'], queryFn: subjectApi.all })
  const create = useMutation({
    mutationFn: () => adminClassApi.createSubject({ code: code.trim().toUpperCase(), name: name.trim() }),
    onSuccess: (s) => {
      toast(`Đã tạo môn ${s.code}`, 'success')
      setCode('')
      setName('')
      qc.invalidateQueries({ queryKey: ['subjects'] })
    },
  })
  const needle = filter.trim().toLowerCase()
  const shown = (q.data ?? []).filter((s) => `${s.code} ${s.name}`.toLowerCase().includes(needle))
  return (
    <section className="card space-y-3">
      <h2 className="section-title">Môn học</h2>
      <form className="flex flex-wrap items-end gap-2" onSubmit={(e: FormEvent) => { e.preventDefault(); create.mutate() }}>
        <label className="w-32"><span className="label">Mã môn</span>
          <input className="input uppercase placeholder:normal-case" maxLength={10} placeholder="VD: IT3180" value={code} onChange={(e) => setCode(e.target.value)} />
        </label>
        <label className="flex-1 min-w-[180px]"><span className="label">Tên môn</span>
          <input className="input" maxLength={100} value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <button className="btn-primary" disabled={!code.trim() || !name.trim() || create.isPending}>{create.isPending ? 'Đang tạo...' : 'Tạo môn'}</button>
      </form>
      {create.isError && <p className="error-text" role="alert">{create.error.message}</p>}
      {q.isPending && <CardSkeleton />}
      {q.isError && <ErrorBox error={q.error} onRetry={() => q.refetch()} />}
      {q.isSuccess && (
        <>
          <input className="input" type="search" aria-label="Lọc môn học" placeholder={`Lọc trong ${q.data.length} môn`} value={filter} onChange={(e) => setFilter(e.target.value)} />
          <ul className="rounded-lg border border-border divide-y divide-border max-h-96 overflow-y-auto fb-scroll">
            {shown.map((s) => (
              <li key={s.subject_id} className="px-3 py-2 text-sm flex gap-3">
                <span className="w-20 shrink-0 font-semibold">{s.code}</span>
                <span className="min-w-0 break-words">{s.name}</span>
              </li>
            ))}
            {shown.length === 0 && <li className="px-3 py-6 text-sm text-center text-textMuted">Không có môn nào khớp.</li>}
          </ul>
        </>
      )}
    </section>
  )
}

export default function AdminClassesPage() {
  return (
    <>
      <PageHeader title="Môn học và lớp" desc="Tạo môn học trước, sau đó nhập lớp học phần của môn đó." />
      <ImportClass />
      <Subjects />
    </>
  )
}
