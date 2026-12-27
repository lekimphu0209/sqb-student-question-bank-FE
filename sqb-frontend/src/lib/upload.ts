import { mediaApi } from '@/api/endpoints'
import type { MediaPurpose } from '@/api/types'
import { MESSAGES } from '@/i18n/messages'
import { LIMITS } from './validation'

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
    // Fallback: upload trực tiếp qua backend
    try {
      const urls: string[] = []
      for (const f of files) {
        const r = await mediaApi.uploadDirect(f, purpose)
        urls.push(r.url)
      }
      return urls
    } catch (e2) {
      // Probe live 2026-12-27: PUT R2 từ production fail vì R2 CORS chỉ whitelist localhost:5173
      // ("Failed to fetch" gốc là lỗi browser block preflight). Fallback /medias/upload qua
      // Vercel proxy cũng chịu giới hạn body serverless ~4.5MB — video lớn không qua được.
      // Fix đúng nằm ở infra: thêm production origin vào R2 CORS. Ghi rõ cả 2 nguyên nhân
      // thay vì chỉ ném lỗi gốc "Failed to fetch" vô nghĩa.
      const big = files.some((f) => f.size > 4.5 * 1024 * 1024)
      const hint = big ? ' File vượt ~4.5MB nên không thể đi đường vòng qua proxy — cần backend mở CORS R2 cho tên miền production.' : ''
      const m1 = e instanceof Error ? e.message : String(e)
      const m2 = e2 instanceof Error ? e2.message : String(e2)
      throw new Error(`Upload thất bại (R2: ${m1}; dự phòng: ${m2}).${hint}`)
    }
  }
}
