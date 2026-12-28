import { applyEmotes } from '@/lib/emote'
import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import UserLink from '@/components/UserLink'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import type { Post } from '@/api/types'
import { postApi, reactApi } from '@/api/endpoints'
import { useAuthStore } from '@/store/auth'
import { countWords, LIMITS, validatePostContent } from '@/lib/validation'
import { previewUrl, uploadImages, validatePostMedia } from '@/lib/upload'
import { Avatar, Badge, mediaType, mediaUrl, Modal, resolveMediaUrl, timeAgo } from './ui'
import ReportModal from './ReportModal'
import RichText from './RichText'
import Lightbox from './Lightbox'
import PostComments from './PostComments'
import { FileText, Flag, ImagePlus, Link2, MessageCircle, MoreHorizontal, Pencil, StickyNote, ThumbsUp, Trash2, X } from 'lucide-react'
import { toast } from '@/lib/toast'

const COLLAPSE_CHARS = 300

// Tên tệp có dấu % không hợp lệ làm decodeURIComponent ném lỗi và sập cả trang
function fileName(url: string): string {
  const name = url.split('/').pop() || 'tai-lieu'
  try {
    return decodeURIComponent(name)
  } catch {
    return name
  }
}

// Badge nhỏ theo loại bài (phi chức năng đặc thù SQB)
function postTypeLabel(t?: string): string | null {
  if (!t || t === 'SOCIAL_POST') return null
  if (t.includes('LECTURER') || t.includes('NOTE')) return 'Ghi chú GV'
  if (t.includes('VIDEO')) return 'Video bài giảng'
  if (t.includes('SESSION') || t.includes('QUESTION')) return 'Phiên câu hỏi'
  return null
}

export default function PostCard({ post, showComments = false }: { post: Post; showComments?: boolean }) {
  const me = useAuthStore((s) => s.user)
  const isOwner = me?.user_id === post.author?.user_id
  const isLecturer = me?.role === 'LECTURER' || me?.role === 'ADMIN'
  const navigate = useNavigate()
  const onDetailPage = useLocation().pathname === `/posts/${post.post_id}`
  const [expanded, setExpanded] = useState(false)
  const [liked, setLiked] = useState(post.reacted_by_me)
  const [count, setCount] = useState(post.react_count)
  const [menuOpen, setMenuOpen] = useState(false)
  const [editing, setEditing] = useState(false)
  const [editText, setEditText] = useState(post.content)
  // Media trong phiên chỉnh sửa: media cũ còn giữ + file mới chọn (upload lúc lưu)
  const [editMedia, setEditMedia] = useState(post.media_urls ?? [])
  const [editFiles, setEditFiles] = useState<File[]>([])
  const editFileRef = useRef<HTMLInputElement>(null)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [reportOpen, setReportOpen] = useState(false)
  const [noteOpen, setNoteOpen] = useState(false)
  const [noteText, setNoteText] = useState('')
  const [lightbox, setLightbox] = useState<number | null>(null)
  const [editErr, setEditErr] = useState<string | null>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const commentInputRef = useRef<HTMLInputElement | null>(null)
  const qc = useQueryClient()

  // Đóng menu khi click ra ngoài
  useEffect(() => {
    if (!menuOpen) return
    const onClick = (e: MouseEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) setMenuOpen(false)
    }
    document.addEventListener('mousedown', onClick)
    return () => document.removeEventListener('mousedown', onClick)
  }, [menuOpen])

  const invalidatePosts = () => {
    qc.invalidateQueries({ queryKey: ['feed'] })
    qc.invalidateQueries({ queryKey: ['my-posts'] })
    qc.invalidateQueries({ queryKey: ['post', post.post_id] })
  }

  const like = useMutation({
    mutationFn: () => reactApi.toggle('POST', post.post_id, 'LIKE'),
    onMutate: () => {
      setLiked(!liked)
      setCount((c) => c + (liked ? -1 : 1))
    },
    onError: () => {
      setLiked(liked)
      setCount(post.react_count)
    },
    onSuccess: (d) => {
      setLiked(d.my_reaction != null)
      setCount(d.total_count)
      qc.invalidateQueries({ queryKey: ['post', post.post_id] })
      // Trang cá nhân lấy bài từ danh sách khác: đánh dấu cũ để lần mở sau thấy đúng lượt thích
      qc.invalidateQueries({ queryKey: ['my-posts'], refetchType: 'none' })
    },
  })

  // Số liệu mới từ máy chủ (tải lại, thích ở trang khác) phải thay số đang hiện
  const liking = like.isPending
  useEffect(() => {
    if (liking) return
    setLiked(post.reacted_by_me)
    setCount(post.react_count)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [post.reacted_by_me, post.react_count])

  const update = useMutation({
    mutationFn: async () => {
      // Backend spec: mediaUrls thay thế toàn bộ danh sách cũ — gửi media cũ còn giữ + media mới upload (object MediaItem như khi tạo bài)
      const uploaded = editFiles.length ? await uploadImages(editFiles, 'POST') : []
      const newItems = uploaded.map((url, i) => ({
        url,
        type: (editFiles[i].type.startsWith('video/') ? 'VIDEO' : 'IMAGE') as 'VIDEO' | 'IMAGE',
        name: editFiles[i].name,
        size: editFiles[i].size,
      }))
      return postApi.update(post.post_id, {
        content: applyEmotes(editText.trim()),
        media_urls: [...editMedia, ...newItems],
        // Backend bắt buộc visibility mọi PUT — giữ nguyên của bài, fallback PUBLIC nếu response thiếu
        visibility: post.visibility ?? 'PUBLIC',
      })
    },
    onSuccess: () => {
      setEditing(false)
      setEditErr(null)
      invalidatePosts()
    },
    onError: (e: Error) => setEditErr(e.message),
  })

  const remove = useMutation({
    mutationFn: () => postApi.remove(post.post_id),
    onSuccess: () => {
      setDeleteOpen(false)
      toast('Đã xoá bài viết', 'success')
      // Ở trang chi tiết mà tải lại thì chỉ còn "không tìm thấy bài viết"
      if (onDetailPage) navigate('/', { replace: true })
      else qc.invalidateQueries({ queryKey: ['post', post.post_id] })
      qc.invalidateQueries({ queryKey: ['feed'] })
      qc.invalidateQueries({ queryKey: ['my-posts'] })
    },
  })

  // GV ghi chú chuyên môn lên bài viết (PUT /posts/{id}/lecturer-notes)
  const noteMut = useMutation({
    mutationFn: () => postApi.lecturerNotes(post.post_id, noteText.trim()),
    onSuccess: () => {
      setNoteOpen(false)
      invalidatePosts()
      toast('Đã lưu ghi chú chuyên môn', 'success')
    },
    onError: (e: Error) => toast(e.message, 'error'),
  })

  function saveEdit() {
    // Bài chỉ có media (video/tài liệu) hợp lệ với content rỗng — không bắt nhập chữ khi sửa
    const hasMedia = editMedia.length + editFiles.length > 0
    if (!editText.trim() && hasMedia) return update.mutate()
    const err = validatePostContent(editText)
    if (err) return setEditErr(err)
    update.mutate()
  }

  function onPickEditMedia(list: FileList | null) {
    if (!list) return
    const room = Math.max(0, LIMITS.maxImages - editMedia.length)
    const picked = [...editFiles, ...Array.from(list)]
    const next = picked.slice(0, room)
    const err = validatePostMedia(next, room)
    if (err) return setEditErr(err)
    setEditErr(picked.length > room ? `Mỗi bài tối đa ${LIMITS.maxImages} ảnh/video, phần chọn thừa đã được bỏ.` : null)
    setEditFiles(next)
  }

  const content = post.content ?? ''
  const long = content.length > COLLAPSE_CHARS
  const text = long && !expanded ? content.slice(0, COLLAPSE_CHARS) + '…' : content
  const imageUrls = post.media_urls?.filter((m) => mediaType(m) === 'IMAGE').map((m) => resolveMediaUrl(mediaUrl(m)) ?? mediaUrl(m)) ?? []
  // Video bài giảng/video đính kèm — trước đây bị lọc bỏ nên post LEARNING_VIDEO trông như trống nội dung
  const videoUrls = post.media_urls?.filter((m) => mediaType(m) === 'VIDEO').map((m) => resolveMediaUrl(mediaUrl(m)) ?? mediaUrl(m)) ?? []
  // Tài liệu đính kèm (PDF...) — hiển thị chip tải xuống thay vì lọc bỏ
  const docUrls = post.media_urls?.filter((m) => mediaType(m) === 'DOCUMENT').map((m) => resolveMediaUrl(mediaUrl(m)) ?? mediaUrl(m)) ?? []

  return (
    <article className="card space-y-3">
      <header className="flex items-start gap-3">
        <Avatar src={post.author?.avatar_url} frame={post.author?.frame_url} name={post.author?.full_name ?? '?'} />
        <div className="leading-tight flex-1">
          <div className="flex items-center gap-2 flex-wrap">
            <UserLink id={post.author?.user_id} className="font-semibold hover:underline">
              {post.author?.full_name}
            </UserLink>
            {postTypeLabel(post.post_type) && <Badge tone="muted">{postTypeLabel(post.post_type)}</Badge>}
          </div>
          <div className="text-xs text-textMuted flex items-center gap-1">
            {timeAgo(post.created_at)}
            {(post.is_edited ?? (post.updated_at != null && post.updated_at !== post.created_at)) && ' · Đã chỉnh sửa'}
            {post.subject_name && ` · ${post.subject_name}`}
          </div>
        </div>

        {/* Menu ⋯ */}
        <div ref={menuRef} className="relative">
          <button
            className="w-8 h-8 rounded-full flex items-center justify-center text-textMuted hover:bg-hoverBg"
            onClick={() => setMenuOpen((o) => !o)}
            aria-label="Tuỳ chọn bài viết"
          >
            <MoreHorizontal size={18} />
          </button>
          {menuOpen && (
            <div className="dropdown absolute right-0 top-full z-20 !p-1 w-44">
              <button
                className="dropdown-item w-full text-sm"
                onClick={() => {
                  setMenuOpen(false)
                  navigator.clipboard
                    .writeText(`${location.origin}/posts/${post.post_id}`)
                    .then(() => toast('Đã sao chép liên kết', 'success'))
                    .catch(() => toast('Không sao chép được liên kết', 'error'))
                }}
              >
                <Link2 size={15} />Sao chép liên kết
              </button>
              {isOwner ? (
                <>
                  <button
                    className="dropdown-item w-full text-sm"
                    onClick={() => {
                      setMenuOpen(false)
                      setEditText(post.content)
                      setEditMedia((post.media_urls ?? []).map((m) => typeof (m as unknown) === 'string' ? { key: m as unknown as string, url: m as unknown as string, type: mediaType(m as unknown as string) } : m))
                      setEditFiles([])
                      setEditErr(null)
                      setEditing(true)
                    }}
                  >
                    <Pencil size={15} />Chỉnh sửa
                  </button>
                  <button
                    className="dropdown-item w-full text-sm text-danger"
                    onClick={() => {
                      setMenuOpen(false)
                      setDeleteOpen(true)
                    }}
                  >
                    <Trash2 size={15} />Xoá bài viết
                  </button>
                </>
              ) : (
                <>
                {isLecturer && post.can_edit_lecturer_note && (
                  <button
                    className="dropdown-item w-full text-sm"
                    onClick={() => {
                      setMenuOpen(false)
                      setNoteText(post.lecturer_note ?? '')
                      setNoteOpen(true)
                    }}
                  >
                    <StickyNote size={14} />Ghi chú chuyên môn
                  </button>
                )}
                <button
                  className="dropdown-item w-full text-sm"
                  onClick={() => {
                    setMenuOpen(false)
                    setReportOpen(true)
                  }}
                >
                  <Flag size={15} />Báo cáo bài viết
                </button>
                </>
              )}
            </div>
          )}
        </div>
      </header>

      {editing ? (
        <div className="space-y-2">
          <textarea
            className="input min-h-[90px]"
            value={editText}
            onChange={(e) => setEditText(e.target.value)}
          />

          {/* Media hiện có (xoá được) + media mới chọn */}
          {(editMedia.length > 0 || editFiles.length > 0) && (
            <div className="grid grid-cols-4 gap-1">
              {editMedia.map((m, i) => (
                <div key={`old-${i}`} className="relative group">
                  {m.type === 'VIDEO' ? (
                    <video src={resolveMediaUrl(m.url) ?? m.url} className="aspect-square w-full rounded-md object-cover bg-black" />
                  ) : m.type === 'DOCUMENT' ? (
                    <div className="aspect-square w-full rounded-md bg-bg border border-border flex flex-col items-center justify-center gap-1 p-1">
                      <FileText size={18} className="text-textMuted" />
                      <span className="text-[10px] text-textMuted truncate w-full text-center">{m.name ?? 'Tài liệu'}</span>
                    </div>
                  ) : (
                    <img src={resolveMediaUrl(m.url) ?? m.url} alt="" className="aspect-square w-full rounded-md object-cover bg-bg" />
                  )}
                  <button
                    className="absolute top-1 right-1 bg-black/60 text-white rounded-full w-5 h-5 flex items-center justify-center opacity-0 group-hover:opacity-100 focus-visible:opacity-100 [@media(hover:none)]:opacity-100"
                    onClick={() => setEditMedia((ms) => ms.filter((_, idx) => idx !== i))}
                    aria-label="Gỡ media khỏi bài viết"
                  >
                    <X size={12} />
                  </button>
                </div>
              ))}
              {editFiles.map((f, i) => (
                <div key={`new-${i}`} className="relative group">
                  {f.type.startsWith('video/') ? (
                    <video src={previewUrl(f)} className="aspect-square w-full rounded-md object-cover bg-black" />
                  ) : (
                    <img src={previewUrl(f)} alt={f.name} className="aspect-square w-full rounded-md object-cover bg-bg" />
                  )}
                  <button
                    className="absolute top-1 right-1 bg-black/60 text-white rounded-full w-5 h-5 flex items-center justify-center opacity-0 group-hover:opacity-100 focus-visible:opacity-100 [@media(hover:none)]:opacity-100"
                    onClick={() => setEditFiles((fs) => fs.filter((_, idx) => idx !== i))}
                    aria-label="Bỏ ảnh mới chọn"
                  >
                    <X size={12} />
                  </button>
                </div>
              ))}
            </div>
          )}

          <div className="flex items-center gap-2">
            <button
              className="btn-ghost !h-8 px-2.5 text-xs flex items-center gap-1.5"
              onClick={() => editFileRef.current?.click()}
              disabled={editMedia.length + editFiles.length >= LIMITS.maxImages}
            >
              <ImagePlus size={15} className="text-success" />Thêm ảnh/video ({editMedia.length + editFiles.length}/{LIMITS.maxImages})
            </button>
            <input
              ref={editFileRef}
              type="file"
              accept="image/*,video/*"
              multiple
              hidden
              onChange={(e) => {
                onPickEditMedia(e.target.files)
                e.target.value = ''
              }}
            />
          </div>

          <div className="flex items-center justify-between">
            <span className={`text-xs ${countWords(editText) > LIMITS.postWords ? 'text-danger' : 'text-textMuted'}`}>
              {countWords(editText)}/{LIMITS.postWords} từ
            </span>
            <div className="flex gap-2">
              <button className="btn-ghost" onClick={() => setEditing(false)}>Huỷ</button>
              <button className="btn-primary" onClick={saveEdit} disabled={update.isPending}>
                {update.isPending ? 'Đang lưu...' : 'Lưu'}
              </button>
            </div>
          </div>
          {editErr && <p className="error-text">{editErr}</p>}
        </div>
      ) : (
        // Bài chỉ có media (content rỗng) không render đoạn text trống chiếm chỗ
        !!post.content && (
          <p className="whitespace-pre-wrap text-[15px] [overflow-wrap:anywhere]">
            <RichText text={text} />
            {long && !expanded && (
              <button className="text-textMuted font-medium ml-1 hover:underline" onClick={() => setExpanded(true)}>
                Xem thêm
              </button>
            )}
          </p>
        )
      )}

      {post.lecturer_note && (
        <div className="rounded-lg bg-primary/5 border border-primary/20 px-3 py-2.5 text-sm">
          <div className="font-semibold text-primary flex items-center gap-1.5">
            <StickyNote size={14} className="shrink-0" />
            {post.noted_lecturer?.full_name ? `Lời nhắn của ${post.noted_lecturer.full_name}` : 'Lời nhắn của giảng viên'}
          </div>
          <p className="mt-1 whitespace-pre-wrap [overflow-wrap:anywhere]">{post.lecturer_note}</p>
        </div>
      )}

      {videoUrls.map((u) => (
        <video
          key={u}
          src={u}
          controls
          preload="metadata"
          className="w-full max-h-[420px] rounded-lg bg-black"
        />
      ))}

      {docUrls.map((u) => (
        <a
          key={u}
          href={u}
          target="_blank"
          rel="noreferrer"
          className="flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm font-medium text-primary hover:bg-hoverBg"
        >
          <FileText size={18} className="shrink-0" />
          <span className="truncate">{fileName(u)}</span>
        </a>
      ))}

      {imageUrls.length > 0 && (() => {
        const imgs = imageUrls
        const n = imgs.length
        // Lưới ảnh kiểu FB: 1 ảnh to, 2 ảnh 2 cột, 3 ảnh (1 lớn + 2 nhỏ), 4+ lưới 2x2 với overlay +N
        const cell = (u: string, i: number, cls: string) => (
          <div key={i} className={`relative overflow-hidden rounded-md bg-bg ${cls}`}>
            <img
              src={u}
              alt=""
              className="absolute inset-0 w-full h-full object-cover cursor-pointer hover:opacity-95"
              onClick={() => setLightbox(i)}
            />
            {i === 3 && n > 4 && (
              <button
                className="absolute inset-0 bg-black/50 text-white text-2xl font-bold"
                onClick={() => setLightbox(3)}
              >
                +{n - 4}
              </button>
            )}
          </div>
        )
        if (n === 0) return null
        if (n === 1) return <div className="grid">{cell(imgs[0], 0, 'aspect-[16/10]')}</div>
        if (n === 2) return <div className="grid grid-cols-2 gap-0.5">{imgs.map((u, i) => cell(u, i, 'aspect-[4/3]'))}</div>
        if (n === 3)
          return (
            <div className="grid grid-cols-2 grid-rows-2 gap-0.5">
              {cell(imgs[0], 0, 'row-span-2')}
              {cell(imgs[1], 1, 'aspect-[2/1]')}
              {cell(imgs[2], 2, 'aspect-[2/1]')}
            </div>
          )
        return (
          <div className="grid grid-cols-2 gap-0.5">
            {imgs.slice(0, 4).map((u, i) => cell(u, i, 'aspect-[4/3]'))}
          </div>
        )
      })()}

      <footer className="space-y-1">
        {/* Hàng đếm kiểu FB: icon like tròn xanh + số, bên phải số bình luận — chỉ hiện khi có */}
        {(count > 0 || post.comment_count > 0) && (
          <div className="flex items-center justify-between text-[13px] text-textMuted">
            {/* Số lượt thích hiển thị bằng chữ — không dùng icon vì không có tương tác xem danh sách người react */}
            <span>{count > 0 && `${count} lượt thích`}</span>
            {post.comment_count > 0 && (
              <Link to={`/posts/${post.post_id}`} className="hover:underline">
                {post.comment_count} bình luận
              </Link>
            )}
          </div>
        )}
        {/* Thanh hành động kiểu FB: Thích | Bình luận (không có Chia sẻ) */}
        <div className="grid grid-cols-2 border-t border-border -mx-4 -mb-3 px-4 pt-1 text-textMuted">
          <button
            className={`flex items-center justify-center gap-1.5 h-8 rounded-md text-[15px] font-semibold transition-colors duration-150 hover:bg-hoverBg ${liked ? 'text-like' : ''}`}
            onClick={() => like.mutate()}
            disabled={like.isPending}
          >
            <ThumbsUp size={18} key={String(liked)} className={liked ? 'fill-current animate-like-pop' : ''} />
            Thích
          </button>
          {showComments ? (
            // Trong feed: nút Bình luận focus thẳng ô nhập inline — đúng hành vi Facebook, không nhảy trang
            <button
              className="flex items-center justify-center gap-1.5 h-8 rounded-md text-[15px] font-semibold text-textMuted transition-colors duration-150 hover:bg-hoverBg"
              onClick={() => {
                commentInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
                commentInputRef.current?.focus()
              }}
            >
              <MessageCircle size={18} />
              Bình luận
            </button>
          ) : (
            <Link
              to={`/posts/${post.post_id}`}
              className="flex items-center justify-center gap-1.5 h-8 rounded-md text-[15px] font-semibold transition-colors duration-150 hover:bg-hoverBg"
            >
              <MessageCircle size={18} />
              Bình luận
            </Link>
          )}
        </div>
      </footer>

      {/* Bình luận inline kiểu FB — chỉ khi trong feed (showComments); trang chi tiết render section riêng */}
      {showComments && (
        <div className="border-t border-border pt-3">
          <PostComments postId={post.post_id} preview externalInputRef={commentInputRef} />
        </div>
      )}

      {/* Xác nhận xoá */}
      <Modal open={deleteOpen} onClose={() => setDeleteOpen(false)} title="Xoá bài viết?">
        <p className="text-sm text-textMuted">Bài viết sẽ bị xoá vĩnh viễn, không thể khôi phục.</p>
        {remove.isError && <p className="error-text">{(remove.error as Error).message}</p>}
        <div className="flex gap-2">
          <button className="btn-ghost flex-1" onClick={() => setDeleteOpen(false)}>Huỷ</button>
          <button
            className="btn-primary flex-1 !bg-dangerSolid"
            onClick={() => remove.mutate()}
            disabled={remove.isPending}
          >
            {remove.isPending ? 'Đang xoá...' : 'Xoá'}
          </button>
        </div>
      </Modal>

      <Modal open={noteOpen} onClose={() => setNoteOpen(false)} title="Ghi chú chuyên môn">
        <textarea
          className="input min-h-[90px]"
          placeholder="Nhận xét/lời khuyên chuyên môn cho bài viết này..."
          value={noteText}
          onChange={(e) => setNoteText(e.target.value)}
        />
        <div className="flex gap-2">
          <button className="btn-ghost flex-1" onClick={() => setNoteOpen(false)}>Huỷ</button>
          <button
            className="btn-primary flex-1"
            disabled={!noteText.trim() || noteMut.isPending}
            onClick={() => noteMut.mutate()}
          >
            {noteMut.isPending ? 'Đang lưu...' : 'Lưu ghi chú'}
          </button>
        </div>
      </Modal>

      <ReportModal open={reportOpen} onClose={() => setReportOpen(false)} targetType="POST" targetId={post.post_id} />
      {lightbox !== null && (
        <Lightbox images={imageUrls} index={lightbox} onClose={() => setLightbox(null)} onNavigate={setLightbox} />
      )}
    </article>
  )
}
