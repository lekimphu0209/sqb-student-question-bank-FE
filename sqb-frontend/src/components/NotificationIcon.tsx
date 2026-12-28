import {
  AlertTriangle, Award, BadgeCheck, BarChart3, Bell, Flag, FlagTriangleRight, MessageCircle, Reply, ShieldAlert, Trophy, UserCheck, UserPlus, XCircle,
  type LucideIcon,
} from 'lucide-react'

// Mỗi loại thông báo của backend có một icon và màu riêng, dùng chung cho chuông và trang Thông báo
const TYPES: Record<string, [LucideIcon, string]> = {
  FRIEND_REQUEST: [UserPlus, 'bg-sent'],
  FRIEND_ACCEPTED: [UserCheck, 'bg-sent'],
  NEW_COMMENT: [MessageCircle, 'bg-successSolid'],
  COMMENT_REPLY: [Reply, 'bg-successSolid'],
  QUESTION_APPROVED: [BadgeCheck, 'bg-successSolid'],
  EARNED_BADGE: [Award, 'bg-warningSolid'],
  BADGE_REVOKED: [XCircle, 'bg-dangerSolid'],
  QUESTION_ERROR_REPORTED: [FlagTriangleRight, 'bg-dangerSolid'],
  QUESTION_ERROR_PENALTY: [AlertTriangle, 'bg-dangerSolid'],
  GAME5_SEMESTER_RECAP: [BarChart3, 'bg-sent'],
  LEADERBOARD_HONOR: [Trophy, 'bg-warningSolid'],
  REPORT_REVIEWED: [Flag, 'bg-sent'],
  MODERATION_NOTICE: [ShieldAlert, 'bg-dangerSolid'],
}

// Icon nhỏ ở góc ảnh đại diện (kiểu FB)
export default function NotificationIcon({ type }: { type: string }) {
  const [Icon, bg] = TYPES[type] ?? [Bell, 'bg-sent']
  return (
    <span data-noti={type} className={`absolute -bottom-1 -right-1 w-[22px] h-[22px] rounded-full ${bg} text-white flex items-center justify-center border-2 border-surface`}>
      <Icon size={12} strokeWidth={2.5} aria-hidden />
    </span>
  )
}
