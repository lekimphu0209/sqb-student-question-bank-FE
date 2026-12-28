import type { ProposeQuestion } from '@/api/types'

// Bản nháp phiên đề xuất, giữ ở máy theo từng tài khoản để tải lại trang không mất công soạn
export interface ProposeDraft {
  title: string
  content: string
  subjectId: number | ''
  courseClassId: number | ''
  questions: ProposeQuestion[]
}

const key = (userId: number) => `sqb-propose:${userId}`

export function hasDraftContent(d: ProposeDraft): boolean {
  return !!(d.title.trim() || d.content.trim() || d.questions.some((q) => q.content.trim() || q.explanation?.trim() || q.options.some((o) => o.text.trim())))
}

export function loadDraft(userId: number): ProposeDraft | null {
  try {
    const d = JSON.parse(localStorage.getItem(key(userId)) ?? 'null') as ProposeDraft | null
    const ok = d && typeof d.title === 'string' && typeof d.content === 'string' && Array.isArray(d.questions) &&
      d.questions.length > 0 && d.questions.every((q) => typeof q?.content === 'string' && Array.isArray(q.options) && q.options.every((o) => typeof o?.text === 'string'))
    return ok && hasDraftContent(d) ? d : null
  } catch {
    return null
  }
}

export function saveDraft(userId: number, d: ProposeDraft | null) {
  try {
    if (d && hasDraftContent(d)) localStorage.setItem(key(userId), JSON.stringify(d))
    else localStorage.removeItem(key(userId))
  } catch {
    /* bộ nhớ trình duyệt bị chặn: chỉ mất bản nháp */
  }
}
