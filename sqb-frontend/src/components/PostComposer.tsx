import { useRef, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { postApi } from '@/api/endpoints'
import { useAuthStore } from '@/store/auth'
import { countWords, LIMITS, validatePostContent } from '@/lib/validation'
import { previewUrl, uploadImages, validatePostMedia } from '@/lib/upload'
import { useSingleFlight } from '@/lib/singleFlight'
import { applyEmotes, insertAtCursor } from '@/lib/emote'
import { useMyName } from '@/lib/me'
import EmoteButton from './EmoteButton'
import { Avatar, Modal } from './ui'
import { useNavigate } from 'react-router-dom'
import { ImagePlus, PenLine, X } from 'lucide-react'

export default function PostComposer() {
  const me = useAuthStore((s) => s.user)
  const myName = useMyName()
  const shortName = myName.trim().split(/\s+/).pop()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const [content, setContent] = useState('')
  const [files, setFiles] = useState<File[]>([])
  const [error, setError] = useState<string | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const textRef = useRef<HTMLTextAreaElement>(null)
  const qc = useQueryClient()

  const create = useMutation({
    mutationFn: useSingleFlight(async () => {
      // Upload ảnh trước (presign -> PUT R2 -> verify), fallback /medias/upload
      const urls = files.length ? await uploadImages(files, 'POST') : undefined
      // Backend yêu cầu media_urls là object MediaItem (probe live: mảng string trần -> lỗi 1003 JSON không đúng định dạng)
      const media_urls = urls?.map((url, i) => ({
        url,
        type: (files[i].type.startsWith('video/') ? 'VIDEO' : 'IMAGE') as 'VIDEO' | 'IMAGE',
        name: files[i].name,
        size: files[i].size,
      }))
      return postApi.create({ content: applyEmotes(content.trim()), media_urls, visibility: 'PUBLIC', post_type: 'SOCIAL_POST' })
    }),
    onSuccess: () => {
      setContent('')
      setFiles([])
      setError(null)
      setOpen(false)
      qc.invalidateQueries({ queryKey: ['feed'] })
      qc.invalidateQueries({ queryKey: ['my-posts'] })
    },
    onError: (e: Error) => setError(e.message),
  })

  function onPickImages(list: FileList | null) {
    if (!list) return
    const picked = [...files, ...Array.from(list)]
    const next = picked.slice(0, LIMITS.maxImages)
    const err = validatePostMedia(next)
    if (err) {
      setError(err)
      return
    }
    setError(picked.length > next.length ? `Mỗi bài tối đa ${LIMITS.maxImages} ảnh/video, phần chọn thừa đã được bỏ.` : null)
    setFiles(next)
  }

  function submit() {
    // Backend chấp nhận bài không chữ miễn có media (verified: post 1570/1554 content rỗng)
    if (!content.trim() && files.length === 0) return setError(validatePostContent(content))
    if (content.trim()) {
      const err = validatePostContent(content)
      if (err) return setError(err)
    }
    create.mutate()
  }

  const words = countWords(content)

  return (
    <div className="card space-y-3">
      {/* Pill collapsed kiểu Facebook: avatar + ô tròn -> mở modal đăng bài */}
      <div className="flex items-center gap-2">
        <Avatar src={me?.avatar_url} frame={me?.frame_url} name={myName} size={40} />
        <button
          className="input-pill !h-10 min-w-0 truncate text-left text-textMuted flex-1 hover:bg-border/50"
          onClick={() => setOpen(true)}
        >
          {shortName} ơi, bạn đang nghĩ gì thế?
        </button>
      </div>
      <div className="border-t border-border pt-1.5 flex">
        <button
          className="flex-1 min-w-0 flex items-center justify-center gap-1.5 h-9 rounded-md text-[15px] font-semibold text-textMuted hover:bg-hoverBg transition-colors duration-150"
          onClick={() => setOpen(true)}
        >
          <ImagePlus size={18} className="text-success shrink-0" />Ảnh/video
        </button>
        <button
          className="flex-1 min-w-0 flex items-center justify-center gap-1.5 h-9 rounded-md text-[15px] font-semibold text-textMuted hover:bg-hoverBg transition-colors duration-150"
          onClick={() => navigate('/questions/propose')}
        >
          <PenLine size={18} className="text-primary shrink-0" /><span className="truncate">Đề xuất câu hỏi</span>
        </button>
      </div>

      <Modal open={open} onClose={() => setOpen(false)} title="Tạo bài viết">
      <div className="space-y-3">
      <div className="flex items-center gap-2">
        <Avatar src={me?.avatar_url} frame={me?.frame_url} name={myName} size={40} />
        <div className="leading-tight">
          <div className="font-semibold">{myName}</div>
          <span className="inline-flex items-center gap-1 rounded-md bg-secondaryBtn px-1.5 py-0.5 text-[11px] font-medium">Công khai</span>
        </div>
      </div>
      <textarea
        ref={textRef}
        className="w-full min-h-[140px] resize-y bg-transparent text-2xl outline-none placeholder:text-textMuted/70"
        placeholder={`${shortName} ơi, bạn đang nghĩ gì thế?`}
        aria-label="Nội dung bài viết"
        value={content}
        onChange={(e) => setContent(e.target.value)}
      />

      {files.length > 0 && (
        <div className="grid grid-cols-4 gap-1">
          {files.map((f, i) => (
            <div key={i} className="relative group">
              {f.type.startsWith('video/') ? (
                <video
                  src={previewUrl(f)}
                  controls
                  className="aspect-square w-full rounded-md object-cover bg-black"
                />
              ) : (
                <img
                  src={previewUrl(f)}
                  alt={f.name}
                  className="aspect-square w-full rounded-md object-cover bg-bg"
                />
              )}
              <button
                className="absolute top-1 right-1 bg-black/60 text-white rounded-full w-5 h-5 text-xs opacity-0 group-hover:opacity-100 focus-visible:opacity-100 [@media(hover:none)]:opacity-100"
                onClick={() => setFiles((fs) => fs.filter((_, idx) => idx !== i))}
                aria-label="Xoá ảnh"
              >
                <X size={12} />
              </button>
            </div>
          ))}
        </div>
      )}

      <div className="flex items-center justify-between rounded-md border border-border px-3 py-2">
        <span className="text-sm font-semibold text-textMuted">Thêm vào bài viết</span>
        <div className="flex items-center gap-1">
          <button
            className="w-9 h-9 rounded-full hover:bg-hoverBg flex items-center justify-center"
            onClick={() => fileRef.current?.click()}
            disabled={files.length >= LIMITS.maxImages}
            aria-label="Thêm ảnh"
          >
            <ImagePlus size={18} className="text-success shrink-0" />
          </button>
          <EmoteButton onPick={(emoji) => { setContent((t) => insertAtCursor(textRef.current, t, emoji)); textRef.current?.focus() }} />
          <input
            ref={fileRef}
            type="file"
            accept="image/*,video/*"
            multiple
            hidden
            onChange={(e) => {
              onPickImages(e.target.files)
              e.target.value = ''
            }}
          />
        </div>
      </div>
      <div className="flex items-center justify-between text-xs text-textMuted">
        <span className={words > LIMITS.postWords ? 'text-danger' : ''}>
          {words}/{LIMITS.postWords} từ · media {files.length}/{LIMITS.maxImages}
        </span>
        {error && <span className="error-text !mt-0">{error}</span>}
      </div>
      <button className="btn-primary w-full" onClick={submit} disabled={create.isPending || (!content.trim() && files.length === 0)}>
        {create.isPending ? 'Đang đăng...' : 'Đăng'}
      </button>
      </div>
      </Modal>
    </div>
  )
}
