import FilePicker from '@/components/FilePicker'
import { useMemo, useState, type FormEvent } from 'react'
import { useMutation } from '@tanstack/react-query'
import { adminAccountApi } from '@/api/endpoints'
import type { BulkImportResult, IssuedCredential, NewUserRole } from '@/api/types'
import IssuedCredentials, { LeaveGuard } from '@/components/IssuedCredentials'
import { Badge, ConfirmModal, PageHeader, Tabs } from '@/components/ui'
import { IMPORT_COLUMNS, parseAccounts, readTextFile } from '@/lib/accountImport'
import { toast } from '@/lib/toast'
import { validateEmail, validatePassword } from '@/lib/validation'

const TABS = [
  { key: 'register', label: 'Tạo tài khoản' },
  { key: 'verify', label: 'Xác thực OTP' },
  { key: 'reset', label: 'Đặt lại mật khẩu' },
  { key: 'bulk', label: 'Nhập hàng loạt' },
]

const ErrorText = ({ error }: { error: unknown }) =>
  error ? <p className="error-text" role="alert">{(error as Error).message}</p> : null

function RegisterForm({ onDone }: { onDone: (email: string) => void }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [role, setRole] = useState<NewUserRole>('STUDENT')
  const create = useMutation({
    mutationFn: async () => {
      const bad = validateEmail(email) ?? validatePassword(password)
      if (bad) throw new Error(bad)
      await adminAccountApi.register({ email: email.trim(), password, role })
    },
    onSuccess: () => {
      toast('Đã tạo tài khoản và gửi mã OTP tới email', 'success')
      onDone(email.trim())
      setEmail('')
      setPassword('')
    },
  })
  function submit(e: FormEvent) {
    e.preventDefault()
    create.mutate()
  }
  return (
    <form className="card space-y-3" onSubmit={submit} noValidate>
      <p className="text-sm text-textMuted">Hệ thống gửi mã OTP 6 số tới email này. Tài khoản dùng được sau khi xác thực mã.</p>
      <label className="block"><span className="label">Email</span>
        <input className="input" type="email" autoComplete="off" value={email} onChange={(e) => setEmail(e.target.value)} />
      </label>
      <label className="block"><span className="label">Mật khẩu</span>
        <input className="input" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
      </label>
      <label className="block"><span className="label">Vai trò</span>
        <select className="input" value={role} onChange={(e) => setRole(e.target.value as NewUserRole)}>
          <option value="STUDENT">Sinh viên</option>
          <option value="LECTURER">Giảng viên</option>
        </select>
      </label>
      <ErrorText error={create.error} />
      <button className="btn-primary w-full" disabled={!email.trim() || !password || create.isPending}>
        {create.isPending ? 'Đang tạo...' : 'Tạo tài khoản'}
      </button>
    </form>
  )
}

function VerifyForm({ email, setEmail }: { email: string; setEmail: (v: string) => void }) {
  const [code, setCode] = useState('')
  const checkEmail = () => {
    const bad = validateEmail(email)
    if (bad) throw new Error(bad)
  }
  const verify = useMutation({
    mutationFn: async () => {
      checkEmail()
      await adminAccountApi.verify(email.trim(), code)
    },
    onSuccess: () => {
      toast(`Đã kích hoạt ${email.trim()}`, 'success')
      setCode('')
      setEmail('')
    },
  })
  const resend = useMutation({
    mutationFn: async () => {
      checkEmail()
      await adminAccountApi.resendVerify(email.trim())
    },
    onSuccess: () => toast('Đã gửi lại mã OTP', 'success'),
  })
  const busy = verify.isPending || resend.isPending
  function submit(e: FormEvent) {
    e.preventDefault()
    resend.reset()
    verify.mutate()
  }
  return (
    <form className="card space-y-3" onSubmit={submit} noValidate>
      <label className="block"><span className="label">Email tài khoản</span>
        <input className="input" type="email" autoComplete="off" value={email} onChange={(e) => setEmail(e.target.value)} />
      </label>
      <label className="block"><span className="label">Mã OTP</span>
        <input className="input" inputMode="numeric" autoComplete="off" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} />
      </label>
      <ErrorText error={verify.error ?? resend.error} />
      <div className="flex flex-wrap gap-2">
        <button className="btn-primary flex-1" disabled={!email.trim() || code.length !== 6 || busy}>
          {verify.isPending ? 'Đang xác thực...' : 'Xác thực'}
        </button>
        <button type="button" className="btn-ghost flex-1" disabled={!email.trim() || busy} onClick={() => { verify.reset(); resend.mutate() }}>
          {resend.isPending ? 'Đang gửi...' : 'Gửi lại mã'}
        </button>
      </div>
    </form>
  )
}

function ResetForm() {
  const [email, setEmail] = useState('')
  const [invalid, setInvalid] = useState<string | null>(null)
  const [confirming, setConfirming] = useState(false)
  // Mật khẩu tạm giữ trong state riêng, không để lại trong cache của mutation
  const [issued, setIssued] = useState<IssuedCredential | null>(null)
  const reset = useMutation({
    mutationFn: async () => setIssued(await adminAccountApi.resetPassword(email.trim())),
    onSuccess: () => {
      setConfirming(false)
      setEmail('')
    },
  })
  function submit(e: FormEvent) {
    e.preventDefault()
    const bad = validateEmail(email)
    setInvalid(bad)
    if (bad) return
    reset.reset()
    setConfirming(true)
  }
  return (
    <div className="space-y-4">
      <form className="card space-y-3" onSubmit={submit} noValidate>
        <p className="text-sm text-textMuted">Hệ thống sinh mật khẩu tạm và buộc người dùng đổi mật khẩu ở lần đăng nhập sau.</p>
        <label className="block"><span className="label">Email tài khoản</span>
          <input className="input" type="email" autoComplete="off" value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        {invalid && <p className="error-text" role="alert">{invalid}</p>}
        <button className="btn-primary w-full" disabled={!email.trim()}>Đặt lại mật khẩu</button>
      </form>
      {issued && <div className="card"><IssuedCredentials items={[issued]} onSaved={() => {}} /></div>}
      {confirming && (
        <ConfirmModal
          title="Đặt lại mật khẩu?"
          confirmLabel="Đặt lại"
          onConfirm={() => reset.mutate()}
          onClose={() => setConfirming(false)}
          pending={reset.isPending}
          error={reset.error}
        >
          <p>Mật khẩu hiện tại của <b>{email.trim()}</b> sẽ hết hiệu lực và tài khoản bị đăng xuất khỏi mọi thiết bị.</p>
        </ConfirmModal>
      )}
    </div>
  )
}

function BulkForm() {
  const [text, setText] = useState('')
  const [fileError, setFileError] = useState<string | null>(null)
  const [result, setResult] = useState<BulkImportResult | null>(null)
  const [unsaved, setUnsaved] = useState(false)
  const rows = useMemo(() => parseAccounts(text), [text])
  const good = rows.filter((r) => !r.error)
  const bad = rows.filter((r) => r.error)
  const run = useMutation({
    mutationFn: async () => {
      const r = await adminAccountApi.bulkImport(good.map((g) => g.user))
      setResult(r)
      setUnsaved(!!r.credentials?.length)
    },
    onSuccess: () => setText(''),
  })
  async function pick(file?: File) {
    if (!file) return
    setFileError(null)
    try {
      setText(await readTextFile(file))
    } catch (e) {
      setFileError((e as Error).message)
    }
  }

  if (result) {
    return (
      <div className="card space-y-3">
        <LeaveGuard active={unsaved} />
        <div className="flex flex-wrap gap-2">
          <Badge tone="success">{result.total_success} tạo thành công</Badge>
          {result.total_failed > 0 && <Badge tone="danger">{result.total_failed} thất bại</Badge>}
        </div>
        {!!result.errors?.length && (
          <ul className="text-sm text-danger list-disc pl-5 space-y-1 break-words">
            {result.errors.map((e, i) => <li key={i}>{e}</li>)}
          </ul>
        )}
        {!!result.credentials?.length && <IssuedCredentials items={result.credentials} onSaved={() => setUnsaved(false)} />}
        <button className="btn-ghost w-full" disabled={unsaved} onClick={() => setResult(null)}>
          {unsaved ? 'Chép hoặc tải mật khẩu tạm để nhập tiếp' : 'Nhập danh sách khác'}
        </button>
      </div>
    )
  }

  return (
    <div className="card space-y-3">
      <LeaveGuard active={run.isPending} />
      <p className="text-sm text-textMuted">
        Chép các ô từ Excel rồi dán vào đây, hoặc chọn tệp CSV. Thứ tự cột: {IMPORT_COLUMNS.map((c) => c.label).join(', ')}.
        Chỉ bắt buộc email và họ tên; bỏ trống vai trò là sinh viên. Nếu dòng đầu là tiêu đề, cột được nhận theo tên.
      </p>
      <label className="block"><span className="label">Danh sách tài khoản</span>
        <textarea className="input min-h-[140px] font-mono !text-xs" wrap="off" spellCheck={false} value={text} onChange={(e) => setText(e.target.value)} />
      </label>
      <label className="block"><span className="label">Hoặc chọn tệp CSV</span>
        <FilePicker accept=".csv,.txt,.tsv" fileName={null} onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = '' }} />
      </label>
      {fileError && <p className="error-text" role="alert">{fileError}</p>}
      {rows.length > 0 && (
        <>
          <div className="flex flex-wrap gap-2">
            <Badge tone="success">{good.length} dòng hợp lệ</Badge>
            {bad.length > 0 && <Badge tone="danger">{bad.length} dòng lỗi, sẽ bỏ qua</Badge>}
          </div>
          <ul className="rounded-lg border border-border divide-y divide-border max-h-72 overflow-y-auto fb-scroll">
            {[...bad, ...good].map((r) => (
              <li key={r.line} className="px-3 py-2 text-sm">
                <div className="flex items-start justify-between gap-3">
                  <span className="min-w-0">
                    <span className="block font-semibold break-words">{r.user.full_name || '(thiếu họ tên)'}</span>
                    <span className="block text-xs text-textMuted break-all">{[r.user.student_lecturer_code, r.user.email].filter(Boolean).join(' · ')}</span>
                  </span>
                  <span className="text-xs text-textMuted whitespace-nowrap">{r.user.role === 'LECTURER' ? 'Giảng viên' : 'Sinh viên'}</span>
                </div>
                {r.error && <p className="text-xs text-danger mt-0.5">Dòng {r.line}: {r.error}</p>}
              </li>
            ))}
          </ul>
        </>
      )}
      <ErrorText error={run.error} />
      <button className="btn-primary w-full" disabled={!good.length || run.isPending} onClick={() => run.mutate()}>
        {run.isPending ? 'Đang tạo tài khoản...' : `Tạo ${good.length} tài khoản`}
      </button>
    </div>
  )
}

export default function AdminAccountsPage() {
  const [tab, setTab] = useState('register')
  const [otpEmail, setOtpEmail] = useState('')
  // Giữ mọi tab trong DOM: đổi tab không làm mất mật khẩu tạm vừa cấp
  return (
    <>
      <PageHeader title="Tài khoản" desc="Cấp và quản lý tài khoản sinh viên, giảng viên." />
      <Tabs tabs={TABS} active={tab} onChange={setTab} />
      <div hidden={tab !== 'register'}><RegisterForm onDone={(e) => { setOtpEmail(e); setTab('verify') }} /></div>
      <div hidden={tab !== 'verify'}><VerifyForm email={otpEmail} setEmail={setOtpEmail} /></div>
      <div hidden={tab !== 'reset'}><ResetForm /></div>
      <div hidden={tab !== 'bulk'}><BulkForm /></div>
    </>
  )
}
