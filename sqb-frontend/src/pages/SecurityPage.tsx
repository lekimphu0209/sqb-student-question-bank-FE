import { useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import { KeyRound, Lock, ShieldAlert, Trash2 } from 'lucide-react'
import { authApi, userApi } from '@/api/endpoints'
import { useAuthStore } from '@/store/auth'
import { Modal } from '@/components/ui'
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
      <h2 className="font-semibold flex items-center gap-2">
        <KeyRound size={18} className="text-primary" /> Đổi mật khẩu
      </h2>
      <div>
        <label className="label">Mật khẩu hiện tại</label>
        <input type="password" className="input" value={oldPw} onChange={(e) => setOldPw(e.target.value)} />
      </div>
      <div>
        <label className="label">Mật khẩu mới (tối thiểu 8 ký tự)</label>
        <input type="password" className="input" value={newPw} onChange={(e) => setNewPw(e.target.value)} />
      </div>
      <div>
        <label className="label">Xác nhận mật khẩu mới</label>
        <input type="password" className="input" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
      </div>
      {err && <p className="error-text">{err}</p>}
      <button className="btn-primary" onClick={submit} disabled={change.isPending}>
        {change.isPending ? 'Đang đổi...' : 'Đổi mật khẩu'}
      </button>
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
    if (!/^\d{4,8}$/.test(pin)) return setErr('PIN phải gồm 4-8 chữ số')
    setErr(null)
    save.mutate()
  }

  return (
    <div className="card space-y-3">
      <h2 className="font-semibold flex items-center gap-2">
        <Lock size={18} className="text-primary" /> PIN kho trò chuyện ẩn
      </h2>
      <p className="text-xs text-textMuted">
        Đặt PIN để mở kho trò chuyện ẩn trong trang Tin nhắn (giống Secret Vault).
      </p>
      <div>
        <label className="label">PIN cũ (để trống nếu đặt lần đầu)</label>
        <input
          type="password" inputMode="numeric" className="input" maxLength={8}
          value={oldPin} onChange={(e) => setOldPin(e.target.value.replace(/\D/g, ''))}
        />
      </div>
      <div>
        <label className="label">PIN mới (4-8 chữ số)</label>
        <input
          type="password" inputMode="numeric" className="input" maxLength={8}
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
      toast('Tài khoản đã bị xoá vĩnh viễn', 'success')
      logout()
      navigate('/login')
    },
    onError: (e: Error) => setErr(e.message),
  })

  return (
    <div className="card space-y-3 border-danger/40">
      <h2 className="font-semibold text-danger flex items-center gap-2">
        <ShieldAlert size={18} /> Xoá tài khoản
      </h2>
      <p className="text-sm text-textMuted">
        Xoá vĩnh viễn tài khoản và toàn bộ dữ liệu liên quan. Hành động này không thể hoàn tác.
      </p>
      <button className="btn-primary !bg-danger" onClick={() => setOpen(true)}>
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
            className="btn-primary !bg-danger"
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
      <h1 className="text-xl font-bold">Bảo mật & Tài khoản</h1>
      <ChangePasswordCard />
      <HiddenPinCard />
      <DeleteAccountCard />
    </>
  )
}
