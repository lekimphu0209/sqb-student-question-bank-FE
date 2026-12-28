import { markManualLogout } from '@/lib/returnTo'
import { useState } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import { Trash2 } from 'lucide-react'
import { authApi, userApi } from '@/api/endpoints'
import { useAuthStore } from '@/store/auth'
import { Modal, PageHeader } from '@/components/ui'
import { toast } from '@/lib/toast'

function ChangePasswordCard() {
  const [oldPw, setOldPw] = useState('')
  const [newPw, setNewPw] = useState('')
  const [confirm, setConfirm] = useState('')
  const [err, setErr] = useState<string | null>(null)

  const change = useMutation({
    mutationFn: () => authApi.changePassword(oldPw, newPw),
    onSuccess: () => {
      setOldPw(''); setNewPw(''); setConfirm(''); setErr(null)
      toast('Đã đổi mật khẩu. Các thiết bị khác sẽ cần đăng nhập lại.', 'success')
    },
    onError: (e: Error) => setErr(e.message),
  })

  function submit() {
    if (!oldPw) return setErr('Nhập mật khẩu hiện tại')
    if (newPw.length < 8) return setErr('Mật khẩu mới tối thiểu 8 ký tự')
    if (newPw !== confirm) return setErr('Xác nhận mật khẩu không khớp')
    setErr(null)
    change.mutate()
  }

  return (
    <div className="card space-y-3">
      <h2 className="font-semibold">Đổi mật khẩu</h2>
      <div>
        <label className="label" htmlFor="security-page-1">Mật khẩu hiện tại</label>
        <input id="security-page-1" type="password" className="input" value={oldPw} onChange={(e) => setOldPw(e.target.value)} />
      </div>
      <div>
        <label className="label" htmlFor="security-page-2">Mật khẩu mới (tối thiểu 8 ký tự)</label>
        <input id="security-page-2" type="password" className="input" value={newPw} onChange={(e) => setNewPw(e.target.value)} />
      </div>
      <div>
        <label className="label" htmlFor="security-page-3">Xác nhận mật khẩu mới</label>
        <input id="security-page-3" type="password" className="input" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
      </div>
      {err && <p className="error-text">{err}</p>}
      <button className="btn-primary" onClick={submit} disabled={change.isPending}>
        {change.isPending ? 'Đang đổi...' : 'Đổi mật khẩu'}
      </button>
    </div>
  )
}

function VerifyEmailCard() {
  const [code, setCode] = useState('')
  const me = useQuery({ queryKey: ['profile', 'me'], queryFn: userApi.me })
  const ask = useMutation({
    mutationFn: authApi.requestEmailCode,
    onSuccess: () => toast('Đã gửi mã tới email của bạn', 'success'),
    onError: (e: Error) => toast(e.message, 'error'),
  })
  const confirm = useMutation({
    mutationFn: () => authApi.confirmEmail(code.trim()),
    onSuccess: () => {
      void me.refetch()
      toast('Đã xác thực email', 'success')
    },
    onError: (e: Error) => toast(e.message, 'error'),
  })
  if (me.data?.verified !== false) return null
  return (
    <div className="card space-y-3">
      <h2 className="font-semibold">Xác thực email</h2>
      <p className="text-sm text-textMuted">Email {me.data.email} chưa được xác thực.</p>
      <button className="btn-ghost" disabled={ask.isPending} onClick={() => ask.mutate()}>{ask.isPending ? 'Đang gửi...' : 'Gửi mã xác thực'}</button>
      <div className="flex gap-2">
        <input className="input" inputMode="numeric" autoComplete="one-time-code" placeholder="Mã trong email" aria-label="Mã xác thực email" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} />
        <button className="btn-primary shrink-0" disabled={code.length !== 6 || confirm.isPending} onClick={() => confirm.mutate()}>Xác nhận</button>
      </div>
    </div>
  )
}

function HiddenPinCard() {
  const [pin, setPin] = useState('')
  const [oldPin, setOldPin] = useState('')
  const [err, setErr] = useState<string | null>(null)

  const save = useMutation({
    mutationFn: () => userApi.setHiddenChatPin(pin, oldPin || undefined),
    onSuccess: () => {
      setPin(''); setOldPin(''); setErr(null)
      toast('Đã lưu mã PIN kho trò chuyện ẩn', 'success')
    },
    onError: (e: Error) => setErr(e.message),
  })

  function submit() {
    if (!/^\d{6}$/.test(pin)) return setErr('PIN phải gồm đúng 6 chữ số')
    if (oldPin && oldPin.length !== 6) return setErr('PIN cũ phải gồm đúng 6 chữ số')
    setErr(null)
    save.mutate()
  }

  return (
    <div className="card space-y-3">
      <h2 className="font-semibold">PIN kho trò chuyện ẩn</h2>
      <p className="text-xs text-textMuted">
        Đặt PIN để mở kho trò chuyện ẩn ở trang Đoạn chat.
      </p>
      <div>
        <label className="label" htmlFor="security-page-4">PIN cũ (để trống nếu đặt lần đầu)</label>
        <input id="security-page-4"
          type="password" inputMode="numeric" className="input" maxLength={6}
          value={oldPin} onChange={(e) => setOldPin(e.target.value.replace(/\D/g, ''))}
        />
      </div>
      <div>
        <label className="label" htmlFor="security-page-5">PIN mới (6 chữ số)</label>
        <input id="security-page-5"
          type="password" inputMode="numeric" className="input" maxLength={6}
          value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
        />
      </div>
      {err && <p className="error-text">{err}</p>}
      <button className="btn-primary" onClick={submit} disabled={save.isPending}>
        {save.isPending ? 'Đang lưu...' : 'Lưu PIN'}
      </button>
    </div>
  )
}

function DeleteAccountCard() {
  const navigate = useNavigate()
  const logout = useAuthStore((s) => s.logout)
  const [open, setOpen] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  const del = useMutation({
    mutationFn: userApi.deleteMe,
    onSuccess: () => {
      toast('Đã gửi yêu cầu xoá tài khoản', 'success')
      markManualLogout()
      logout()
      navigate('/login')
    },
    onError: (e: Error) => setErr(e.message),
  })

  // Backend có thể xếp lịch xoá thay vì xoá ngay — cho người dùng thấy và huỷ được
  const schedule = useQuery({ queryKey: ['account-deletion'], queryFn: userApi.deletion })
  const cancel = useMutation({
    mutationFn: userApi.cancelDeletion,
    onSuccess: () => {
      void schedule.refetch()
      toast('Đã huỷ yêu cầu xoá tài khoản', 'success')
    },
    onError: (e: Error) => toast(e.message, 'error'),
  })
  const scheduledFor = schedule.data?.scheduled_for

  return (
    <div className="card space-y-3 border-danger/40">
      <h2 className="font-semibold text-danger">Xoá tài khoản</h2>
      <p className="text-sm text-textMuted">
        Xoá vĩnh viễn tài khoản và toàn bộ dữ liệu liên quan. Hành động này không thể hoàn tác.
      </p>
      {scheduledFor && (
        <div className="rounded-lg bg-danger/10 px-3 py-2.5 text-sm flex flex-wrap items-center justify-between gap-2">
          <span>Tài khoản sẽ bị xoá vào {new Date(scheduledFor).toLocaleString('vi-VN')}.</span>
          {schedule.data?.can_cancel && (
            <button className="btn-ghost" disabled={cancel.isPending} onClick={() => cancel.mutate()}>
              {cancel.isPending ? 'Đang huỷ...' : 'Huỷ yêu cầu xoá'}
            </button>
          )}
        </div>
      )}
      <button className="btn-primary !bg-dangerSolid" disabled={!!scheduledFor} onClick={() => setOpen(true)}>
        <Trash2 size={15} className="inline mr-1.5 -mt-0.5" />Xoá tài khoản của tôi
      </button>

      <Modal open={open} onClose={() => setOpen(false)} title="Xác nhận xoá tài khoản">
        <p className="text-sm">
          Bạn chắc chắn muốn xoá vĩnh viễn tài khoản? Mọi bài viết, câu hỏi và dữ liệu sẽ bị xoá.
        </p>
        {err && <p className="error-text">{err}</p>}
        <div className="flex gap-2 justify-end">
          <button className="btn-ghost" onClick={() => setOpen(false)}>Huỷ</button>
          <button
            className="btn-primary !bg-dangerSolid"
            disabled={del.isPending}
            onClick={() => del.mutate()}
          >
            {del.isPending ? 'Đang xoá...' : 'Xoá vĩnh viễn'}
          </button>
        </div>
      </Modal>
    </div>
  )
}

export default function SecurityPage() {
  return (
    <>
      <PageHeader title="Bảo mật & tài khoản" />
      <VerifyEmailCard />
      <ChangePasswordCard />
      <HiddenPinCard />
      <DeleteAccountCard />
    </>
  )
}
