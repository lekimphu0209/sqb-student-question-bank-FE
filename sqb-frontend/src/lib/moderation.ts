import type { AdminReport, ModerationAction, ViolationType } from '@/api/types'

export const VIOLATIONS: Record<ViolationType, string> = {
  HARASSMENT: 'Quấy rối',
  HATE_STATEMENT: 'Phát ngôn thù hận',
  SPAM: 'Spam',
  OTHER: 'Khác',
}
export const TARGETS: Record<AdminReport['target_type'], string> = { POST: 'Bài viết', COMMENT: 'Bình luận', USER: 'Tài khoản' }
export const OUTCOMES: Record<NonNullable<AdminReport['outcome']>, string> = {
  DISMISSED: 'Bỏ qua',
  TARGET_UNAVAILABLE: 'Nội dung không còn',
  ALREADY_MODERATED: 'Đã xử lý trước đó',
  ACTION_TAKEN: 'Đã xử lý vi phạm',
}
export const TARGET_STATES: Record<AdminReport['target_state'], string> = {
  AVAILABLE: 'Đang hiển thị',
  HIDDEN: 'Đã ẩn',
  SUSPENDED: 'Đang bị đình chỉ',
  UNAVAILABLE: 'Không còn',
}
export const ACTIONS: Record<ModerationAction, { label: string; effect: string }> = {
  DISMISS: { label: 'Bỏ qua báo cáo', effect: 'Báo cáo được đóng, đối tượng bị báo cáo không bị ảnh hưởng.' },
  HIDE_CONTENT: { label: 'Ẩn nội dung', effect: 'Nội dung bị ẩn với mọi người. Có thể hoàn tác.' },
  WARN_ACCOUNT: { label: 'Cảnh cáo tài khoản', effect: 'Người dùng nhận cảnh cáo. Không hoàn tác được.' },
  SUSPEND_ACCOUNT: { label: 'Đình chỉ tài khoản', effect: 'Người dùng không dùng được tài khoản trong thời hạn đã chọn. Có thể hoàn tác.' },
}
export const HISTORY: Record<string, string> = {
  HIDE_CONTENT: 'Ẩn nội dung',
  WARN_ACCOUNT: 'Cảnh cáo tài khoản',
  SUSPEND_ACCOUNT: 'Đình chỉ tài khoản',
  RESTORE_CONTENT: 'Khôi phục nội dung',
  LIFT_SUSPENSION: 'Gỡ đình chỉ',
}
export const viDateTime = (iso: string) => new Date(iso).toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' })
