import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'

// Bài của hệ thống không có người đăng (user_id = null): chỉ hiện tên, không dẫn tới trang "/users/null"
export default function UserLink({ id, className, children }: { id?: number | null; className?: string; children: ReactNode }) {
  return id ? <Link to={`/users/${id}`} className={className}>{children}</Link> : <span className={className?.replace('hover:underline', '')}>{children}</span>
}
