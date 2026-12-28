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

const SHRINK_FROM = 600 * 1024
const MAX_SIDE = 2048
// Ảnh chụp điện thoại 3-10MB gửi trong chat chỉ hiện nhỏ: thu về cạnh dài 2048px trước khi tải lên cho nhanh.
// Không thu nhỏ được hoặc kết quả không nhẹ hơn thì dùng nguyên ảnh gốc.
export async function shrinkImage(file: File): Promise<File> {
  if (file.size < SHRINK_FROM || !/^image\/(jpeg|png|webp)$/.test(file.type)) return file
  try {
    const bmp = await createImageBitmap(file) // đã xoay đúng chiều theo EXIF
    const k = Math.min(1, MAX_SIDE / Math.max(bmp.width, bmp.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(bmp.width * k)
    canvas.height = Math.round(bmp.height * k)
    canvas.getContext('2d')!.drawImage(bmp, 0, 0, canvas.width, canvas.height)
    bmp.close()
    // PNG/WebP có thể trong suốt nên giữ WebP; JPEG giữ JPEG
    const type = file.type === 'image/jpeg' ? 'image/jpeg' : 'image/webp'
    const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, type, 0.85))
    if (!blob || blob.type !== type || blob.size >= file.size) return file
    return new File([blob], file.name.replace(/\.[^.]+$/, '') + (type === 'image/jpeg' ? '.jpg' : '.webp'), { type })
  } catch {
    return file
  }
}

// Trình duyệt đã bị kho lưu trữ chặn trong phiên này: tệp nhỏ đi thẳng đường vòng, khỏi mất thêm hai lượt chờ
let storageBlocked = false

// Flow backend thực tế: POST /medias/presign -> PUT từng file lên R2 -> POST /medias/verify
// Fallback: POST /medias/upload trực tiếp qua backend khi presign lỗi.
export async function uploadImages(files: File[], purpose: MediaPurpose = 'POST'): Promise<string[]> {
  if (files.length === 0) return []
  try {
    if (storageBlocked && files.every((f) => f.size <= PROXY_MAX_BYTES)) throw new Error('storage blocked')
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
      }).catch((e) => {
        if (navigator.onLine) storageBlocked = true // lỗi mạng ở đây gần như luôn là CORS
        throw e
      })
      storageBlocked = false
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
