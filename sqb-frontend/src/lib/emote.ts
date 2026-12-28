// Emote kiểu FB-lite: nhập ký tự đặc biệt (:code: hoặc mặt cười ASCII) -> emoji khi gửi.
// Dùng trong bài viết, bình luận, tin nhắn chat theo đúng spec.

export const EMOTES: { code: string; emoji: string }[] = [
  { code: ':smile:', emoji: '😊' },
  { code: ':joy:', emoji: '😂' },
  { code: ':wink:', emoji: '😉' },
  { code: ':love:', emoji: '😍' },
  { code: ':think:', emoji: '🤔' },
  { code: ':sad:', emoji: '😢' },
  { code: ':cry:', emoji: '😭' },
  { code: ':angry:', emoji: '😠' },
  { code: ':wow:', emoji: '😮' },
  { code: ':like:', emoji: '👍' },
  { code: ':heart:', emoji: '❤️' },
  { code: ':fire:', emoji: '🔥' },
  { code: ':clap:', emoji: '👏' },
  { code: ':party:', emoji: '🎉' },
  { code: ':book:', emoji: '📚' },
  { code: ':star:', emoji: '⭐' },
  { code: ':check:', emoji: '✅' },
  { code: ':x:', emoji: '❌' },
  { code: ':question:', emoji: '❓' },
  { code: ':ok:', emoji: '👌' },
  { code: ':pray:', emoji: '🙏' },
  { code: ':muscle:', emoji: '💪' },
  { code: ':sweat:', emoji: '😅' },
  { code: ':zzz:', emoji: '😴' },
]

// Chỉ thay khi mặt cười đứng riêng (trước và sau là khoảng trắng hoặc đầu/cuối), để không ăn vào chữ:
// "Đáp án:D", "ghi chú:oà", "(xem mục 2:)" phải giữ nguyên
const alone = (face: string) => new RegExp(`(^|\\s)${face}(?=\\s|$)`, 'g')
const SHORTCUTS: [RegExp, string][] = [
  [alone(':-?\\)'), '😊'],
  [alone(':-?\\('), '😢'],
  [alone(':D'), '😄'],
  [alone(';-?\\)'), '😉'],
  [alone('<3'), '❤️'],
  [alone(':[oO]'), '😮'],
]

// Áp dụng khi gửi nội dung: thay :code: + ASCII shortcuts -> emoji
export function applyEmotes(text: string): string {
  let out = text.normalize('NFC')
  for (const { code, emoji } of EMOTES) {
    out = out.split(code).join(emoji)
  }
  for (const [re, emoji] of SHORTCUTS) {
    out = out.replace(re, (_, before: string) => before + emoji)
  }
  return out
}

// Chèn emoji vào vị trí con trỏ của textarea, trả về text mới
export function insertAtCursor(el: HTMLTextAreaElement | HTMLInputElement | null, current: string, insert: string): string {
  if (!el) return current + insert
  const start = el.selectionStart ?? current.length
  const end = el.selectionEnd ?? start
  // Đổi nội dung bằng code làm con trỏ nhảy về cuối: trả nó về ngay sau emoji vừa chèn
  const caret = start + insert.length
  requestAnimationFrame(() => el.setSelectionRange(caret, caret))
  return current.slice(0, start) + insert + current.slice(end)
}
