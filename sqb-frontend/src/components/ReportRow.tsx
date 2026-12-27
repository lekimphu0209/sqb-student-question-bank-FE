import { Link } from 'react-router-dom'
import type { AdminReport } from '@/api/types'
import { OUTCOMES, TARGETS, VIOLATIONS } from '@/lib/moderation'
import { Badge, timeAgo } from './ui'

export default function ReportRow({ r }: { r: AdminReport }) {
  return (
    <Link to={`/admin/reports/${r.id}`} className="block px-4 py-3 hover:bg-hoverBg">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-semibold text-sm">{TARGETS[r.target_type] ?? r.target_type}</span>
        <Badge tone="danger">{VIOLATIONS[r.violation_type] ?? r.violation_type}</Badge>
        {r.status === 'PENDING'
          ? <Badge tone="primary">Chờ xử lý</Badge>
          : <Badge tone="muted">{(r.outcome && OUTCOMES[r.outcome]) || 'Đã đóng'}</Badge>}
        <span className="ml-auto text-xs text-textMuted">{timeAgo(r.created_at)}</span>
      </div>
      <p className="text-sm mt-1 line-clamp-2 break-words">{r.preview || <span className="text-textMuted">Không có nội dung xem trước</span>}</p>
      {r.pending_count > 1 && <p className="text-xs text-textMuted mt-1">{r.pending_count} báo cáo đang chờ về cùng đối tượng</p>}
    </Link>
  )
}
