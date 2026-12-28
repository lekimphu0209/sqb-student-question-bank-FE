import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ChevronLeft, ChevronRight, Play, Plus, X } from 'lucide-react'
import { videoApi } from '@/api/endpoints'
import type { VideoPostItem } from '@/api/types'
import { Avatar, mediaThumb, mediaType, mediaUrl, resolveMediaUrl } from './ui'
import { useNavigate } from 'react-router-dom'

// Thanh cuộn ngang kiểu Stories đầu feed — nguồn: video bài giảng của giảng viên
export default function StoryReel() {
  const navigate = useNavigate()
  const q = useQuery({ queryKey: ['story-videos'], queryFn: () => videoApi.list(undefined, null, 3) })
  const [active, setActive] = useState<number | null>(null)

  const items = q.data?.items ?? []
  // Giữ sẵn chỗ khi đang tải để bài viết bên dưới không bị đẩy xuống
  if (q.isPending) return <div className="h-[204px] flex gap-2 overflow-hidden" aria-hidden>{[0, 1, 2].map((i) => <div key={i} className="w-[112px] h-[200px] shrink-0 rounded-xl bg-secondaryBtn animate-pulse" />)}</div>
  if (!q.isSuccess || items.length === 0) return null

  return (
    <>
      <div className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {items.map((v, i) => {
          const media = v.media_urls.find((m) => mediaType(m) === 'VIDEO') ?? v.media_urls[0]
          return (
            <button
              key={v.post_id}
              className="group relative w-[112px] h-[200px] shrink-0 rounded-xl overflow-hidden bg-[#3A3B3C]"
              onClick={() => setActive(i)}
            >
              {media?.thumbnail_url ? (
                <img
                  src={resolveMediaUrl(mediaThumb(media)) ?? ''}
                  alt=""
                  className="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                />
              ) : (
                /* Không có thumbnail: play icon giữa + tên môn — trông chủ đích thay vì khối màu */
                <span className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 text-white px-2">
                  <span className="w-10 h-10 rounded-full bg-white/20 backdrop-blur flex items-center justify-center">
                    <Play size={18} className="fill-current ml-0.5" />
                  </span>
                  <span className="text-[10px] font-medium text-white/80 line-clamp-1">
                    {v.subject_name ?? 'Video bài giảng'}
                  </span>
                </span>
              )}
              <span className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/10 to-transparent" />
              <span className="absolute top-2 left-2 rounded-full ring-2 ring-primary bg-surface">
                <Avatar src={v.author?.avatar_url} frame={v.author?.frame_url} name={v.author?.full_name ?? '?'} size={32} />
              </span>
              <span className="absolute bottom-2 left-2 right-2 text-left text-xs font-semibold text-white line-clamp-2">
                {v.author?.full_name}
              </span>
            </button>
          )
        })}
        {/* Card "thêm" — đi tới trang video */}
        <button
          className="relative w-[112px] h-[200px] shrink-0 rounded-xl overflow-hidden bg-surface border border-border hover:scale-[1.02] transition-transform duration-150 flex flex-col"
          onClick={() => navigate('/videos')}
        >
          <span className="flex-1 bg-primary/10 flex items-center justify-center">
            <span className="w-10 h-10 rounded-full bg-sent text-white flex items-center justify-center">
              <Plus size={22} />
            </span>
          </span>
          <span className="py-2 text-xs font-semibold text-center">Xem tất cả video</span>
        </button>
      </div>

      {active !== null && (
        <StoryViewer items={items} index={active} onClose={() => setActive(null)} onNav={setActive} />
      )}
    </>
  )
}

function StoryViewer({
  items,
  index,
  onClose,
  onNav,
}: {
  items: VideoPostItem[]
  index: number
  onClose: () => void
  onNav: (i: number) => void
}) {
  const v = items[index]
  const media = v.media_urls.find((m) => mediaType(m) === 'VIDEO') ?? v.media_urls[0]
  const [progress, setProgress] = useState(0)

  // Thanh tiến trình theo thời lượng video
  useEffect(() => {
    setProgress(0)
  }, [index])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
      if (e.key === 'ArrowRight' && index < items.length - 1) onNav(index + 1)
      if (e.key === 'ArrowLeft' && index > 0) onNav(index - 1)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [index, items.length, onClose, onNav])

  return (
    <div className="fixed inset-0 z-[60] bg-black flex items-center justify-center" onClick={onClose}>
      {/* Thanh tiến trình trên cùng */}
      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-full max-w-[560px] px-4 pt-3 flex gap-1 z-10">
        {items.map((_, i) => (
          <div key={i} className="flex-1 h-[3px] rounded-full bg-white/30 overflow-hidden">
            <div
              className={`h-full bg-white ${i === index ? 'transition-all duration-300 ease-linear' : ''}`}
              style={{ width: i < index ? '100%' : i === index ? `${progress * 100}%` : 0 }}
            />
          </div>
        ))}
      </div>

      <button
        className="absolute top-8 right-4 z-10 w-10 h-10 rounded-full bg-white/15 text-white flex items-center justify-center hover:bg-white/25"
        onClick={(e) => {
          e.stopPropagation()
          onClose()
        }}
        aria-label="Đóng"
      >
        <X size={22} />
      </button>
      {index > 0 && (
        <button
          className="absolute left-4 top-1/2 -translate-y-1/2 z-10 w-10 h-10 rounded-full bg-white/15 text-white flex items-center justify-center hover:bg-white/25"
          onClick={(e) => {
            e.stopPropagation()
            onNav(index - 1)
          }}
          aria-label="Trước"
        >
          <ChevronLeft size={24} />
        </button>
      )}
      {index < items.length - 1 && (
        <button
          className="absolute right-4 top-1/2 -translate-y-1/2 z-10 w-10 h-10 rounded-full bg-white/15 text-white flex items-center justify-center hover:bg-white/25"
          onClick={(e) => {
            e.stopPropagation()
            onNav(index + 1)
          }}
          aria-label="Sau"
        >
          <ChevronRight size={24} />
        </button>
      )}

      <div
        className="relative w-full max-w-[560px] max-h-[85vh] bg-black/80 rounded-lg overflow-hidden animate-modal-pop flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2 p-3">
          <Avatar src={v.author?.avatar_url} frame={v.author?.frame_url} name={v.author?.full_name ?? '?'} size={36} />
          <div className="text-white">
            <div className="font-semibold text-sm">{v.author?.full_name}</div>
            <div className="text-xs text-white/60">
              {v.subject_name ?? 'Video bài giảng'}
            </div>
          </div>
        </div>
        {media && (
          <video
            key={v.post_id}
            src={resolveMediaUrl(mediaUrl(media)) ?? ''}
            poster={mediaThumb(media)}
            controls
            autoPlay
            className="w-full max-h-[60vh] object-contain bg-black"
            onTimeUpdate={(e) => {
              const el = e.currentTarget
              if (el.duration) setProgress(el.currentTime / el.duration)
            }}
            onEnded={() => index < items.length - 1 && onNav(index + 1)}
          />
        )}
        <p className="p-3 text-white/90 text-sm line-clamp-3">{v.content}</p>
      </div>
    </div>
  )
}
