import type { ChatMessage, MediaPurpose } from '@/api/types'
import { LIMITS } from './validation'

export const MAX_CHAT_FILES = 4
const MAX_DOC_BYTES = 20 * 1024 * 1024
const MAX_PHOTO_BYTES = 20 * 1024 * 1024
const DOC_TYPES: Record<string, string> = {
  pdf: 'application/pdf',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ppt: 'application/vnd.ms-powerpoint',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  txt: 'text/plain',
}
export const CHAT_ACCEPT = ['image/*', 'video/mp4', 'video/webm', ...Object.keys(DOC_TYPES).map((x) => `.${x}`)].join(',')

export type ChatFileKind = 'IMAGE' | 'GIF' | 'VIDEO' | 'DOCUMENT'
const ext = (name: string) => name.split('.').pop()?.toLowerCase() ?? ''

export function chatFileKind(f: File): ChatFileKind | null {
  if (f.type === 'image/gif') return 'GIF'
  if (/^image\/(png|jpe?g|webp)$/.test(f.type)) return 'IMAGE'
  if (/^video\/(mp4|webm)$/.test(f.type)) return 'VIDEO'
  return DOC_TYPES[ext(f.name)] ? 'DOCUMENT' : null
}

export const chatPurpose = (kind: ChatFileKind): MediaPurpose => (kind === 'DOCUMENT' ? 'DOCUMENT' : 'CHAT')

// Máy không cài Office thì trình duyệt để trống loại tệp .docx, .xlsx... nên tự điền theo đuôi
export function withType(f: File): File {
  const type = chatFileKind(f) === 'DOCUMENT' ? DOC_TYPES[ext(f.name)] : f.type
  return type === f.type ? f : new File([f], f.name, { type })
}

export function validateChatFile(f: File): string | null {
  const kind = chatFileKind(f)
  if (!kind) return `Không gửi được "${f.name}". Hỗ trợ ảnh, video MP4/WebM, PDF, Word, Excel, PowerPoint và TXT.`
  if (f.size === 0) return `Tệp "${f.name}" trống.`
  if (kind === 'GIF' && f.size > LIMITS.maxImageBytes) return `Ảnh "${f.name}" vượt quá 4MB.`
  // Ảnh thường được thu nhỏ trước khi tải lên nên nhận được ảnh gốc lớn hơn mức 4MB của máy chủ
  if (kind === 'IMAGE' && f.size > MAX_PHOTO_BYTES) return `Ảnh "${f.name}" vượt quá 20MB.`
  if (kind === 'VIDEO' && f.size > LIMITS.maxVideoBytes) return `Video "${f.name}" vượt quá 100MB.`
  if (kind === 'DOCUMENT' && f.size > MAX_DOC_BYTES) return `Tệp "${f.name}" vượt quá 20MB.`
  return null
}

// Tin nhắn của backend chỉ có loại TEXT, IMAGE, VIDEO, GIF. Tài liệu vì vậy đi dưới dạng tin chữ gồm tên tệp
// và liên kết: nơi khác vẫn đọc được, còn ở đây vẽ thành thẻ tải về.
const DOC_MARK = '📎'
export const docMessage = (name: string, url: string) => `${DOC_MARK} ${name.normalize('NFC').replace(/\s+/g, ' ').trim()}\n${url}`

export function parseDocMessage(content: string | null | undefined): { name: string; url: string; host: string } | null {
  const m = /^📎 (.+)\n(https?:\/\/\S+)$/u.exec((content ?? '').trim())
  if (!m) return null
  try {
    return { name: m[1], url: m[2], host: new URL(m[2]).host }
  } catch {
    return null
  }
}

// Một dòng tóm tắt cho danh sách đoạn chat và phần trích dẫn
export function messageSummary(m: { content?: string | null; message_type?: ChatMessage['message_type'] }): string {
  const text = m.content ?? ''
  if (text.startsWith(DOC_MARK)) return text.split('\n')[0]
  return text || { VIDEO: 'Video', GIF: 'Ảnh GIF' }[m.message_type as string] || 'Ảnh'
}
