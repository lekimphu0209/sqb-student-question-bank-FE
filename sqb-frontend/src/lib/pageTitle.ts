import { useEffect } from 'react'

const BASE = 'SQB — Ngân hàng câu hỏi sinh viên'
// Khớp từ trên xuống, đường dẫn cụ thể đứng trước
const TITLES: [RegExp, string][] = [
  [/^\/$/, 'Bảng tin'],
  [/^\/search/, 'Tìm kiếm'],
  [/^\/friends/, 'Bạn bè'],
  [/^\/notifications/, 'Thông báo'],
  [/^\/messages/, 'Tin nhắn'],
  [/^\/posts\//, 'Bài viết'],
  [/^\/videos/, 'Video bài giảng'],
  [/^\/(me$|users\/)/, 'Trang cá nhân'],
  [/^\/questions\/propose/, 'Đề xuất câu hỏi'],
  [/^\/questions\/my-submissions/, 'Phiên đề xuất của tôi'],
  [/^\/(practice|sessions\/)/, 'Luyện tập'],
  [/^\/games/, 'Minigame'],
  [/^\/shop/, 'Cửa hàng'],
  [/^\/settings\/blocked/, 'Người đã chặn'],
  [/^\/settings\/push/, 'Cài đặt thông báo'],
  [/^\/settings\/devices/, 'Thiết bị'],
  [/^\/settings\/security/, 'Bảo mật'],
  [/^\/lecturer\/classes/, 'Lớp học phần'],
  [/^\/lecturer\/review/, 'Duyệt câu hỏi'],
  [/^\/lecturer\/rewards/, 'Khen thưởng'],
  [/^\/lecturer\/exams\/new/, 'Tạo đề thi'],
  [/^\/lecturer\/exams/, 'Đề thi'],
  [/^\/admin\/accounts/, 'Tài khoản'],
  [/^\/admin\/semesters/, 'Học kỳ'],
  [/^\/admin\/classes/, 'Lớp và môn học'],
  [/^\/admin\/badges/, 'Huy hiệu'],
  [/^\/admin\/reports/, 'Báo cáo vi phạm'],
]

export function usePageTitle(path: string) {
  useEffect(() => {
    const t = TITLES.find(([re]) => re.test(path))?.[1]
    document.title = t ? `${t} | SQB` : BASE
    return () => {
      document.title = BASE
    }
  }, [path])
}
