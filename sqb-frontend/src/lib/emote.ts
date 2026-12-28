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

// Bảng chọn icon. Chỉ dùng icon đã có lâu để máy cũ cũng hiện được.
const list = (s: string) => s.split(' ')
export const EMOJI_GROUPS: { name: string; items: string[] }[] = [
  { name: 'Mặt cười', items: list('😊 😂 😀 😄 😁 😆 😅 🤣 🙂 😉 😍 😘 😎 🤩 😋 😜 🤗 🤭 🤔 🤨 😐 😏 🙄 😬 😌 😴 😷 🤒 🤯 😮 😳 🥺 😢 😭 😤 😠 😡 😱 😰 😓') },
  { name: 'Cử chỉ và trái tim', items: list('👍 👎 👌 ✌️ 🤞 🤟 👈 👉 👆 👇 👋 👏 🙌 🙏 💪 🤝 ❤️ 🧡 💛 💚 💙 💜 💔 💯') },
  { name: 'Học tập', items: list('📚 📖 📝 ✏️ 📌 📎 📐 📊 📅 💡 🧠 🎓 🏫 💻 🔬 🔍 ⏰ ✅ ❌ ❓ ❗ 🏆 🥇 🎯') },
  { name: 'Vui chơi', items: list('🔥 ⭐ ✨ 🎉 🎁 🎂 🎈 🎮 ⚽ 🎵 📷 ☕ 🍕 🍜 🌸 🌞 🌧️ 🚀') },
]

const RECENT_KEY = 'sqb-emoji-recent'
export function recentEmojis(): string[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(RECENT_KEY) ?? '[]')
    const known = new Set(EMOJI_GROUPS.flatMap((g) => g.items))
    return Array.isArray(saved) ? saved.filter((x): x is string => known.has(x)).slice(0, 8) : []
  } catch {
    return []
  }
}
export function rememberEmoji(emoji: string) {
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify([emoji, ...recentEmojis().filter((x) => x !== emoji)].slice(0, 8)))
  } catch {
    // storage bị chặn -> không nhớ
  }
}
