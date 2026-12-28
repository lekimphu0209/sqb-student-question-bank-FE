import { Component, type ErrorInfo, type ReactNode } from 'react'
import { isRouteErrorResponse, useRouteError, Link } from 'react-router-dom'
import { TriangleAlert } from 'lucide-react'
import { ApiError } from '@/api/client'

// Gợi ý hành động theo loại lỗi — không hiển thị stack trace thô ra UI
function friendlyMessage(err: unknown): string {
  if (err instanceof ApiError) return `${err.message} (mã ${err.code})`
  if (err instanceof Error) {
    // Lỗi lazy-load chunk khi deploy bản mới — user chỉ cần tải lại trang
    if (/loading chunk|dynamically imported module|importing a module script|unable to preload/i.test(err.message))
      return !navigator.onLine ? 'Mất kết nối mạng nên chưa mở được trang này. Có mạng lại hãy bấm tải lại trang.' : 'Ứng dụng vừa cập nhật phiên bản mới. Vui lòng tải lại trang.'
    return 'Đã xảy ra lỗi không mong muốn. Vui lòng thử tải lại trang.'
  }
  return 'Đã xảy ra lỗi không mong muốn.'
}

function ErrorView({ err, onRetry }: { err: unknown; onRetry?: () => void }) {
  return (
    <div className="card max-w-lg mx-auto mt-10 text-center space-y-3 py-8">
      <div className="mx-auto w-14 h-14 rounded-full bg-danger/10 text-danger flex items-center justify-center">
        <TriangleAlert size={28} />
      </div>
      <h2 className="font-bold text-lg">Có lỗi xảy ra</h2>
      <p className="text-sm text-textMuted">{friendlyMessage(err)}</p>
      <div className="flex gap-2 justify-center pt-1">
        {onRetry && (
          <button className="btn-primary" onClick={onRetry}>
            Thử lại
          </button>
        )}
        <button className="btn-ghost" onClick={() => window.location.reload()}>
          Tải lại trang
        </button>
        <Link className="btn-ghost" to="/">
          Về trang chủ
        </Link>
      </div>
    </div>
  )
}

// errorElement của react-router: bắt lỗi render/loader trong route con,
// header + nav của Layout vẫn giữ nguyên nên user không bị kẹt màn hình trắng
export function RouteError() {
  const err = useRouteError()
  if (isRouteErrorResponse(err) && err.status === 404) {
    return (
      <div className="card max-w-lg mx-auto mt-10 text-center space-y-3 py-8">
        <h2 className="font-bold text-lg">Không tìm thấy trang</h2>
        <Link className="btn-primary inline-flex" to="/">Về trang chủ</Link>
      </div>
    )
  }
  return <ErrorView err={err} />
}

// Class boundary bọc toàn app — lưới an toàn cuối cùng cho lỗi ngoài router
// (Layout, RequireAuth, ToastHost...). Cho phép reset mà không cần reload.
export default class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null }

  static getDerivedStateFromError(error: Error) {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    // Log ra console để debug production qua DevTools — không gửi đâu cả
    console.error('[ErrorBoundary]', error, info.componentStack)
  }

  render() {
    if (this.state.error) {
      return (
        <div className="min-h-screen bg-bg text-text p-4">
          <ErrorView err={this.state.error} onRetry={() => this.setState({ error: null })} />
        </div>
      )
    }
    return this.props.children
  }
}
