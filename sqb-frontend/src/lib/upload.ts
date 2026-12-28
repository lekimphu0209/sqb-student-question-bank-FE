import { ApiError } from '@/api/client'
import { mediaApi } from '@/api/endpoints'
import type { MediaPurpose } from '@/api/types'
import { MESSAGES } from '@/i18n/messages'
import { LIMITS } from './validation'

// Mỗi file một địa chỉ xem trước cố định: tạo lại ở mỗi lần vẽ làm ảnh/video nháy và tải lại khi đang gõ chữ
const previews = new WeakMap<File, string>()
export function previewUrl(file: File): string {
  let url = previews.get(file)
  if (!url) {
    url = URL.createObjectURL(file)
    previews.set(file, url)
  }
  return url
}

const PROXY_MAX_BYTES = 4.4 * 1024 * 1024

// Validate file ảnh phía client TRƯỚC khi upload (rule: ≤4 ảnh, ≤4MB, không gif)
export function validateImages(files: File[], max = LIMITS.maxImages): string | null {
  if (files.length > max) return MESSAGES.tooManyImages
  for (const f of files) {
    if (!f.type.startsWith('image/')) return MESSAGES.imageOnly
    if (f.type === 'image/gif') return MESSAGES.gifNotAllowed
    if (f.size > LIMITS.maxImageBytes) return MESSAGES.imageTooLarge
  }
  return null
}

// Validate media cho BÀI VIẾT: ảnh theo rule trên, video ≤100MB (backend presign nhận video/mp4 — verified).
// Tối đa 1 video mỗi bài (kết hợp ảnh được), tổng media vẫn ≤ maxImages.
export function validatePostMedia(files: File[], max = LIMITS.maxImages): string | null {
  if (files.length > max) return MESSAGES.tooManyImages
  let videos = 0
  for (const f of files) {
    if (f.type.startsWith('video/')) {
      videos++
      if (videos > 1) return 'Mỗi bài viết chỉ đính kèm được 1 video.'
      if (f.size > LIMITS.maxVideoBytes) return 'Video vượt quá 100MB, hãy chọn video nhỏ hơn.'
      continue
    }
    if (!f.type.startsWith('image/')) return MESSAGES.imageOnly
    if (f.type === 'image/gif') return MESSAGES.gifNotAllowed
    if (f.size > LIMITS.maxImageBytes) return MESSAGES.imageTooLarge
  }
  return null
}

// Flow backend thực tế: POST /medias/presign -> PUT từng file lên R2 -> POST /medias/verify
// Fallback: POST /medias/upload trực tiếp qua backend khi presign lỗi.
export async function uploadImages(files: File[], purpose: MediaPurpose = 'POST'): Promise<string[]> {
  if (files.length === 0) return []
  try {
    const { presigned_urls } = await mediaApi.presign(
      files.map((f) => ({ file_name: f.name, file_size: f.size, content_type: f.type, purpose })),
    )
    const publicUrls: string[] = []
    for (let i = 0; i < files.length; i++) {
      const p = presigned_urls[i]
      const r = await fetch(p.upload_url, {
        method: 'PUT',
        body: files[i],
        headers: { 'Content-Type': files[i].type },
      })
      if (!r.ok) throw new Error(MESSAGES.uploadFailed)
      publicUrls.push(p.public_url)
    }
    const v = await mediaApi.verify(publicUrls)
    if (v.missing_urls?.length) throw new Error(MESSAGES.uploadFailed)
    return publicUrls
  } catch (e) {
    // Kho lưu trữ (R2) mới cho localhost tải thẳng, chưa cho domain Vercel (kiểm lại 2026-12-28: preflight 403).
    // Đường vòng qua proxy Vercel chỉ nhận khoảng 4,5MB, nên file lớn thì báo ngay thay vì gửi rồi hỏng.
    if (files.some((f) => f.size > PROXY_MAX_BYTES)) {
      if (e instanceof ApiError) throw e // backend từ chối vì lý do khác
      throw new Error('Trang này hiện chỉ tải lên được file dưới 4,5MB vì kho lưu trữ chưa cho phép tải thẳng. Hãy chọn file nhỏ hơn.')
    }
    try {
      const urls: string[] = []
      for (const f of files) {
        const r = await mediaApi.uploadDirect(f, purpose)
        urls.push(r.url)
      }
      return urls
    } catch (e2) {
      console.error('[upload]', e, e2)
      throw new Error(e2 instanceof Error && e2.message ? `${MESSAGES.uploadFailed} (${e2.message})` : MESSAGES.uploadFailed)
    }
  }
}
