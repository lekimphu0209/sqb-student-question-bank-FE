import { takePath } from '@/lib/returnTo'
import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { authApi } from '@/api/endpoints'
import { ApiError } from '@/api/client'
import { useAuthStore } from '@/store/auth'
import { validateEmail, validatePassword } from '@/lib/validation'
import { MESSAGES } from '@/i18n/messages'
import { Logo, Modal } from '@/components/ui'

export default function LoginPage() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [errors, setErrors] = useState<{ email?: string; password?: string; form?: string }>({})
  const [loading, setLoading] = useState(false)
  const { deviceId, setAuth } = useAuthStore()
  const navigate = useNavigate()
  const [signupOpen, setSignupOpen] = useState(false)

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    // 1. Validate client trước
    const emailErr = validateEmail(email)
    const passErr = validatePassword(password)
    if (emailErr || passErr) {
      setErrors({ email: emailErr ?? undefined, password: passErr ?? undefined })
      return
    }
    // 2. Không check navigator.onLine (dễ false-positive khi vừa đổi mạng/VPN)
    // axios sẽ trả CLIENT_NETWORK + auto-retry nếu thật sự offline
    setErrors({})
    setLoading(true)
    try {
      const data = await authApi.login({
        email: email.trim(),
        password,
        device_id: deviceId,
        platform: 'WEB',
        device_name: navigator.userAgent.slice(0, 60),
        app_version: '0.1.0',
      })
      const { access_token, refresh_token, ...user } = data
      setAuth(user, access_token, refresh_token)
      navigate(takePath(user.user_id), { replace: true })
    } catch (err) {
      console.error('[login]', err)
      const msg = err instanceof ApiError && err.code === '9990' ? MESSAGES.loginFailed : (err as Error).message
      setErrors({ form: msg })
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-bg flex items-center justify-center p-4">
      {/* Split layout kiểu FB: trái logo + tagline, phải card form */}
      <div className="w-full max-w-[980px] flex flex-col lg:flex-row items-center gap-8 lg:gap-16">
        <div className="flex-1 text-center lg:text-left">
          <div className="flex items-center justify-center lg:justify-start gap-3">
            <Logo size={56} />
            <h1 className="text-6xl font-bold text-primary">SQB</h1>
          </div>
          <p className="text-2xl text-text mt-4 leading-snug">
            SQB giúp bạn kết nối, chia sẻ bài viết và luyện tập ngân hàng câu hỏi cùng sinh viên.
          </p>
        </div>

        <div className="w-full max-w-[400px] shrink-0">
          <form onSubmit={onSubmit} className="card !p-4 space-y-3 shadow-[0_2px_8px_rgba(0,0,0,0.15)]" noValidate>
            <input
              id="email"
              className="input !py-3 !text-[17px]"
              type="email"
              autoComplete="username"
              placeholder="Email"
              aria-label="Email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
            {errors.email && <p className="error-text !mt-0">{errors.email}</p>}
            <input
              id="password"
              className="input !py-3 !text-[17px]"
              type="password"
              autoComplete="current-password"
              placeholder="Mật khẩu"
              aria-label="Mật khẩu"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            {errors.password && <p className="error-text !mt-0">{errors.password}</p>}
            {errors.form && (
              <p className="error-text !mt-0 rounded-md bg-danger/10 border border-danger/30 px-3 py-2">{errors.form}</p>
            )}
            <button className="btn-primary w-full !py-3 !text-lg flex items-center justify-center gap-2" disabled={loading}>
              {loading && <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />}
              {loading ? 'Đang đăng nhập...' : 'Đăng nhập'}
            </button>
            <div className="text-center">
              <button type="button" className="text-sm text-primary hover:underline" onClick={() => setSignupOpen(true)}>
                Quên mật khẩu?
              </button>
            </div>
            <div className="border-t border-border" />
            <div className="text-center pt-1">
              <button
                type="button"
                className="btn !bg-signup hover:!bg-signupHover text-white !px-5 !py-3 !text-[17px]"
                onClick={() => setSignupOpen(true)}
              >
                Tạo tài khoản mới
              </button>
            </div>
          </form>
          <p className="text-sm text-center mt-6 text-textMuted">
            Nền tảng ngân hàng câu hỏi dành cho sinh viên và giảng viên.
          </p>
        </div>
      </div>

      {/* Hệ thống chưa có tự đăng ký / tự đặt lại mật khẩu */}
      <Modal open={signupOpen} onClose={() => setSignupOpen(false)} title="Cần hỗ trợ tài khoản?">
        <p className="text-sm text-textMuted">
          Tài khoản SQB được cấp theo danh sách sinh viên/giảng viên của khoa — không mở đăng ký tự do.
          Vui lòng liên hệ quản trị viên khoa để được tạo tài khoản hoặc đặt lại mật khẩu.
        </p>
        <button className="btn-primary w-full" onClick={() => setSignupOpen(false)}>
          Đã hiểu
        </button>
      </Modal>
    </div>
  )
}
