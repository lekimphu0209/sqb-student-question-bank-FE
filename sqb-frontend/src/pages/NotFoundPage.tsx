import { Link } from 'react-router-dom'
import { Compass } from 'lucide-react'
import { Logo } from '@/components/ui'

// Trang 404 — thay vì redirect âm thầm về trang chủ
export default function NotFoundPage() {
  return (
    <div className="min-h-screen bg-bg flex items-center justify-center p-4">
      <div className="text-center space-y-4">
        <div className="flex justify-center"><Logo size={64} /></div>
        <div className="w-16 h-16 mx-auto rounded-full bg-secondaryBtn flex items-center justify-center text-textMuted">
          <Compass size={28} />
        </div>
        <div>
          <h1 className="text-2xl font-bold">Trang không tồn tại</h1>
          <p className="text-sm text-textMuted mt-1">
            Đường dẫn này không có trên SQB — có thể đã bị xoá hoặc bạn gõ nhầm.
          </p>
        </div>
        <Link to="/" className="btn-primary inline-flex">
          Về trang chủ
        </Link>
      </div>
    </div>
  )
}
