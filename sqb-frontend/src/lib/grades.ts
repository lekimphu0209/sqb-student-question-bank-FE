// Điểm giảng viên chấm cho từng câu. Backend chỉ nhận đánh giá SAU khi chốt phiên,
// nên lúc đang duyệt phải giữ nháp ở máy (localStorage) rồi mới gửi.
export interface Grade {
  stars: number // 1-5 trên giao diện; API dùng 0-4
  comment: string
}
export type Grades = Record<number, Grade>

const key = (sessionId: string | number, userId: number) => `sqb-grades:${userId}:${sessionId}`

export function loadGrades(sessionId: string | number, userId: number): Grades {
  try {
    return (JSON.parse(localStorage.getItem(key(sessionId, userId)) ?? '{}') as Grades) || {}
  } catch {
    return {}
  }
}

export function saveGrades(sessionId: string | number, userId: number, grades: Grades) {
  try {
    if (Object.keys(grades).length) localStorage.setItem(key(sessionId, userId), JSON.stringify(grades))
    else localStorage.removeItem(key(sessionId, userId))
  } catch {
    /* bộ nhớ trình duyệt bị chặn: chỉ mất bản nháp */
  }
}

export const GRADE_LABELS = ['', 'Kém', 'Yếu', 'Đạt', 'Khá', 'Tốt']
export const COMMENT_MAX = 500
