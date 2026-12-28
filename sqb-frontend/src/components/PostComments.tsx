import { useRef, useState } from 'react'
import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { commentApi } from '@/api/endpoints'
import type { Comment } from '@/api/types'
import EmoteButton from '@/components/EmoteButton'
import ReportModal from '@/components/ReportModal'
import { Avatar, ConfirmModal, EmptyState, ErrorBox, resolveMediaUrl, Spinner, timeAgo } from '@/components/ui'
import { validateComment } from '@/lib/validation'
import { applyEmotes, insertAtCursor } from '@/lib/emote'
import { previewUrl, uploadImages, validateImages } from '@/lib/upload'
import { useSingleFlight } from '@/lib/singleFlight'
import { useAuthStore } from '@/store/auth'
import { ImagePlus, Send, X } from 'lucide-react'

function CommentItem({
  c,
  postId,
  onDelete,
  onReport,
  onEdit,
}: {
  c: Comment
  postId: number
  onDelete: (id: number, onDone?: () => void) => void
  onReport: (id: number) => void
  onEdit: (id: number, content: string) => Promise<unknown>
}) {
  const qc = useQueryClient()
  const [editErr, setEditErr] = useState<string | null>(null)
  const [savingEdit, setSavingEdit] = useState(false)
  const me = useAuthStore((s) => s.user)
  const [editing, setEditing] = useState(false)
  const [editText, setEditText] = useState(c.content ?? '')
  const [replyOpen, setReplyOpen] = useState(false)
  const [replyText, setReplyText] = useState('')
  const [replyFile, setReplyFile] = useState<File | null>(null)
  const [replyErr, setReplyErr] = useState<string | null>(null)
  // null = chưa mở rộng, dùng replies embed; sau "xem thêm" thay bằng danh sách đầy đủ fetch từ server
  const [children, setChildren] = useState<Comment[] | null>(null)
  const [loadingReplies, setLoadingReplies] = useState(false)
  const replyInputRef = useRef<HTMLInputElement>(null)
  const replyFileRef = useRef<HTMLInputElement>(null)

  const reply = useMutation({
    mutationFn: useSingleFlight<Comment>(async () => {
      const urls = replyFile ? await uploadImages([replyFile], 'COMMENT') : undefined
      return commentApi.create({
        target_type: 'POST',
        target_id: postId,
        content: applyEmotes(replyText.trim()),
        parent_comment_id: c.comment_id,
        media_url: urls?.[0],
      })
    }),
    onSuccess: (created) => {
      // chèn reply mới vào đầu danh sách ngay (backend xếp mới nhất trước) — khỏi chờ refetch
      setChildren((prev) => [created, ...(prev ?? c.replies ?? []).filter((r) => r.comment_id !== created.comment_id)])
      qc.invalidateQueries({ queryKey: ['post', postId] })
      qc.invalidateQueries({ queryKey: ['feed'] })
      setReplyText('')
      setReplyFile(null)
      setReplyErr(null)
      // giữ box mở + focus để phản hồi tiếp nhiều lần liền
      replyInputRef.current?.focus()
    },
    onError: (e: Error) => setReplyErr(e.message),
  })

  // Danh sách phản hồi đã mở rộng nằm ở đây chứ không ở cache, nên sửa/xoá xong phải cập nhật tại chỗ
  const deleteReply = (id: number, onDone?: () => void) =>
    onDelete(id, () => {
      setChildren((prev) => prev && prev.filter((r) => r.comment_id !== id))
      onDone?.()
    })
  const editReply = async (id: number, content: string) => {
    await onEdit(id, content)
    setChildren((prev) => prev && prev.map((r) => (r.comment_id === id ? { ...r, content } : r)))
  }

  const shown = children ?? c.replies ?? []
  const total = c.reply_count ?? shown.length
  const hiddenCount = Math.max(0, total - shown.length)
  const canExpand = children === null && ((c.has_more_replies ?? false) || hiddenCount > 0)

  // Comment đã xoá/ẩn (backend soft-delete: author null, content bị thay thế) → KHÔNG hiện placeholder ma.
  // Reply còn sống (nếu có) được nâng lên hiển thị trực tiếp thay cha — không mất nội dung, không rác UI.
  const isGhost = c.hidden || c.deleted || !c.author
  if (isGhost) {
    return (
      <>
        {shown.map((r) => (
          <CommentItem key={r.comment_id} c={r} postId={postId} onDelete={deleteReply} onReport={onReport} onEdit={editReply} />
        ))}
        {canExpand && (
          <button
            className="text-xs font-semibold text-textMuted hover:underline pl-4 mt-1"
            onClick={loadReplies}
            disabled={loadingReplies}
          >
            {loadingReplies ? 'Đang tải...' : `Xem thêm ${hiddenCount > 0 ? `${hiddenCount} ` : ''}phản hồi`}
          </button>
        )}
      </>
    )
  }
  // Qua được ghost check phía trên nghĩa là author chắc chắn tồn tại
  const author = c.author!
  const mine = me?.user_id === author.user_id

  async function loadReplies() {
    setLoadingReplies(true)
    try {
      const all: Comment[] = []
      let after: string | null = null
      // fetch hết các trang reply (cap 5 trang × 20 đề phòng thread quá dài)
      for (let page = 0; page < 5; page++) {
        const res = await commentApi.list('POST', postId, after, 20, c.comment_id)
        all.push(...res.items)
        if (!res.pagination.has_next) break
        after = res.pagination.after as string | null
        if (!after) break
      }
      setChildren(all)
    } catch {
      setReplyErr('Không tải được phản hồi, thử lại sau.')
    } finally {
      setLoadingReplies(false)
    }
  }

  async function saveEdit() {
    const content = applyEmotes(editText.trim())
    if (!content || savingEdit) return
    const err = validateComment(content)
    if (err) return setEditErr(err)
    setSavingEdit(true)
    setEditErr(null)
    try {
      await onEdit(c.comment_id, content)
      setEditing(false)
    } catch (e) {
      setEditErr((e as Error).message) // giữ ô sửa mở để không mất chữ vừa gõ
    } finally {
      setSavingEdit(false)
    }
  }

  function sendReply() {
    if ((!replyText.trim() && !replyFile) || reply.isPending) return
    const err = replyText.trim() ? validateComment(replyText) : null
    if (err) return setReplyErr(err)
    reply.mutate()
  }

  return (
    <div className="flex gap-2 group">
      <Avatar src={author.avatar_url} frame={author.frame_url} name={author.full_name} size={32} />
      <div className="flex-1 min-w-0">
        <div className="bg-secondaryBtn rounded-2xl px-3 py-2 inline-block max-w-full">
          <div className="text-[13px] font-semibold">{author.full_name}</div>
          {editing ? (
            <div className="flex items-center gap-2 mt-1">
              <input
                className="input !py-1 text-sm"
                value={editText}
                autoFocus
                onChange={(e) => setEditText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.nativeEvent.isComposing) saveEdit()
                  if (e.key === 'Escape') setEditing(false)
                }}
              />
              <button className="btn-primary !py-1 !px-2 text-xs" onClick={saveEdit} disabled={savingEdit}>{savingEdit ? 'Đang lưu...' : 'Lưu'}</button>
              <button className="btn-ghost !py-1 !px-2 text-xs" onClick={() => setEditing(false)}>Huỷ</button>
            </div>
          ) : (
            // comment chỉ có ảnh → content rỗng, không render khối text trống
            !!c.content && <div className="text-sm whitespace-pre-wrap break-words">{c.content}</div>
          )}
          {editing && editErr && <p className="error-text">{editErr}</p>}
          {c.media_url && <img src={resolveMediaUrl(c.media_url) ?? ''} alt="" className="mt-1 max-h-48 rounded" />}
        </div>
        <div className="text-xs text-textMuted pl-3 mt-0.5 flex items-center gap-2 font-medium">
          <button className="hover:underline" onClick={() => setReplyOpen((o) => !o)}>
            Phản hồi
          </button>
          <span>{timeAgo(c.created_at)}</span>
          {mine ? (
            <>
              <button className="hover:underline opacity-0 group-hover:opacity-100 focus-visible:opacity-100 [@media(hover:none)]:opacity-100" onClick={() => { setEditing(true); setEditErr(null); setEditText(c.content ?? '') }}>
                Sửa
              </button>
              {/* Chủ bình luận được xoá comment của mình (chủ bài viết KHÔNG được xoá) */}
              <button className="hover:underline text-danger opacity-0 group-hover:opacity-100 focus-visible:opacity-100 [@media(hover:none)]:opacity-100" onClick={() => onDelete(c.comment_id)}>
                Xoá
              </button>
            </>
          ) : (
            <button className="hover:underline opacity-0 group-hover:opacity-100 focus-visible:opacity-100 [@media(hover:none)]:opacity-100" onClick={() => onReport(c.comment_id)}>
              Báo cáo
            </button>
          )}
        </div>
        {replyOpen && (
          <div className="mt-2 space-y-2">
            {replyFile && (
              <div className="relative inline-block">
                <img src={previewUrl(replyFile)} alt="" className="h-16 rounded" />
                <button
                  className="absolute -top-2 -right-2 w-5 h-5 rounded-full bg-surface border border-border text-textMuted flex items-center justify-center"
                  onClick={() => setReplyFile(null)}
                  aria-label="Bỏ ảnh"
                >
                  <X size={12} />
                </button>
              </div>
            )}
            <div className="flex gap-2 items-start">
              <Avatar src={me?.avatar_url} frame={me?.frame_url} name={me?.username ?? '?'} size={28} />
              <div className="relative flex-1">
                <input
                  ref={replyFileRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0]
                    e.target.value = ''
                    if (!f) return
                    const msg = validateImages([f], 1)
                    if (msg) setReplyErr(msg)
                    else setReplyFile(f)
                  }}
                />
                <input
                  ref={replyInputRef}
                  className="input-pill !py-1.5 !pr-16 text-sm"
                  placeholder={`Trả lời ${author.full_name}...`}
                  value={replyText}
                  autoFocus
                  onChange={(e) => setReplyText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.nativeEvent.isComposing) sendReply()
                    if (e.key === 'Escape') setReplyOpen(false)
                  }}
                />
                <div className="absolute right-1.5 top-1/2 -translate-y-1/2 flex items-center">
                  <button
                    className="w-7 h-7 rounded-full text-textMuted hover:bg-hoverBg flex items-center justify-center"
                    onClick={() => replyFileRef.current?.click()}
                    aria-label="Đính kèm ảnh"
                  >
                    <ImagePlus size={15} />
                  </button>
                  <EmoteButton onPick={(emoji) => { setReplyText((t) => insertAtCursor(replyInputRef.current, t, emoji)); replyInputRef.current?.focus() }} />
                </div>
              </div>
              <button
                className="btn-primary !py-1.5 !px-3 text-xs self-center"
                onClick={sendReply}
                disabled={(!replyText.trim() && !replyFile) || reply.isPending}
              >
                {reply.isPending ? '...' : 'Gửi'}
              </button>
            </div>
            {replyErr && <p className="error-text">{replyErr}</p>}
          </div>
        )}
        {shown.length > 0 && (
          <div className="mt-2 space-y-2 pl-4 border-l border-border">
            {shown.map((r) => (
              <CommentItem key={r.comment_id} c={r} postId={postId} onDelete={deleteReply} onReport={onReport} onEdit={editReply} />
            ))}
          </div>
        )}
        {canExpand && (
          <button
            className="text-xs font-semibold text-textMuted hover:underline pl-4 mt-1"
            onClick={loadReplies}
            disabled={loadingReplies}
          >
            {loadingReplies ? 'Đang tải...' : `Xem thêm ${hiddenCount > 0 ? `${hiddenCount} ` : ''}phản hồi`}
          </button>
        )}
      </div>
    </div>
  )
}

// Hệ thống bình luận bài viết dùng chung — trang chi tiết (full) và inline trong feed (preview).
// preview: chỉ 2 bình luận gốc đầu; "Xem thêm bình luận" mở rộng inline ngay trong feed (FB-style).
export default function PostComments({
  postId,
  preview = false,
  externalInputRef,
}: {
  postId: number
  preview?: boolean
  // PostCard truyền ref này để nút "Bình luận" trên action bar focus thẳng vào ô nhập inline (kiểu FB)
  externalInputRef?: React.MutableRefObject<HTMLInputElement | null>
}) {
  const qc = useQueryClient()
  const me = useAuthStore((s) => s.user)
  const [text, setText] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [reportId, setReportId] = useState<number | null>(null)
  // preview mode: false = chỉ 2 bình luận; bấm "xem thêm" → mở rộng inline ngay trong feed (không nhảy trang)
  const [expanded, setExpanded] = useState(false)
  const inputRef = useRef<HTMLInputElement | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  // callback ref gắn cả ref nội bộ lẫn ref ngoài
  const setInputRefs = (el: HTMLInputElement | null) => {
    inputRef.current = el
    if (externalInputRef) externalInputRef.current = el
  }

  const comments = useInfiniteQuery({
    queryKey: ['comments', 'POST', postId],
    queryFn: ({ pageParam }) => commentApi.list('POST', postId, pageParam),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => (last.pagination.has_next ? last.pagination.after : undefined),
  })

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ['comments', 'POST', postId] })
    qc.invalidateQueries({ queryKey: ['post', postId] })
    // Refresh feed để số đếm "N bình luận" trên card cập nhật ngay sau khi thêm/xoá bình luận
    qc.invalidateQueries({ queryKey: ['feed'] })
  }

  const [deleting, setDeleting] = useState<{ id: number; onDone?: () => void } | null>(null)
  const del = useMutation({
    mutationFn: (v: { id: number; onDone?: () => void }) => commentApi.remove(v.id),
    onSuccess: (_, v) => {
      v.onDone?.()
      setDeleting(null)
      invalidate()
    },
  })

  const add = useMutation({
    mutationFn: useSingleFlight(async () => {
      const urls = file ? await uploadImages([file], 'COMMENT') : undefined
      return commentApi.create({
        target_type: 'POST',
        target_id: postId,
        content: applyEmotes(text.trim()),
        media_url: urls?.[0],
      })
    }),
    onSuccess: () => {
      setText('')
      setFile(null)
      setError(null)
      invalidate()
    },
    onError: (e: Error) => setError(e.message),
  })

  const edit = useMutation({
    mutationFn: ({ id, content }: { id: number; content: string }) => commentApi.update(id, { content }),
    onSuccess: invalidate,
  })

  const fetched = comments.data?.pages.flatMap((p) => p.items) ?? []
  // preview chưa mở rộng: chỉ 2 bình luận gốc đầu; đã mở rộng → hiện tất cả đã fetch + nút tải trang sau
  const collapsed = preview && !expanded
  const allComments = collapsed ? fetched.slice(0, 2) : fetched
  const hasMore = collapsed && (fetched.length > 2 || !!comments.hasNextPage)

  function submit() {
    // Cho phép gửi comment chỉ có ảnh không cần text — backend chấp nhận content rỗng + media_url (verified)
    if ((!text.trim() && !file) || add.isPending) return
    if (text.trim()) {
      const err = validateComment(text)
      if (err) return setError(err)
    }
    add.mutate()
  }

  const inputRow = (
    <div className="space-y-2">
      {file && (
        <div className="relative inline-block">
          <img src={previewUrl(file)} alt="" className="h-20 rounded" />
          <button
            className="absolute -top-2 -right-2 w-5 h-5 rounded-full bg-surface border border-border text-textMuted flex items-center justify-center"
            onClick={() => setFile(null)}
            aria-label="Bỏ ảnh"
          >
            <X size={12} />
          </button>
        </div>
      )}
      {/* Ô nhập kiểu FB: avatar + pill chứa icon bên trong */}
      <div className="flex gap-2 items-start">
        <Avatar src={me?.avatar_url} frame={me?.frame_url} name={me?.username ?? '?'} size={32} />
        <div className="relative flex-1">
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0]
              e.target.value = ''
              if (!f) return
              const msg = validateImages([f], 1)
              if (msg) setError(msg)
              else setFile(f)
            }}
          />
          <input
            ref={setInputRefs}
            className="input-pill !pr-28"
            placeholder="Viết bình luận..." aria-label="Viết bình luận"
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && !e.nativeEvent.isComposing && submit()}
          />
          <div className="absolute right-1.5 top-1/2 -translate-y-1/2 flex items-center">
            <button
              className="w-8 h-8 rounded-full text-textMuted hover:bg-hoverBg flex items-center justify-center"
              onClick={() => fileRef.current?.click()}
              aria-label="Đính kèm ảnh"
            >
              <ImagePlus size={16} />
            </button>
            <EmoteButton onPick={(emoji) => { setText((t) => insertAtCursor(inputRef.current, t, emoji)); inputRef.current?.focus() }} />
            <button
              className="w-8 h-8 rounded-full text-primary hover:bg-hoverBg flex items-center justify-center disabled:opacity-40"
              onClick={submit}
              disabled={(!text.trim() && !file) || add.isPending}
              aria-label="Gửi bình luận"
            >
              <Send size={16} />
            </button>
          </div>
        </div>
      </div>
      {error && <p className="error-text">{error}</p>}
    </div>
  )

  return (
    <div className={preview ? 'space-y-3' : 'card space-y-4'}>
      {!preview && <h2 className="font-semibold">Bình luận</h2>}

      {comments.isPending && <Spinner />}
      {comments.isError && <ErrorBox error={comments.error} onRetry={() => comments.refetch()} />}
      {comments.isSuccess && allComments.length === 0 && !preview && (
        <EmptyState>Chưa có bình luận nào.</EmptyState>
      )}
      <div className="space-y-3">
        {allComments.map((c) => (
          <CommentItem
            key={c.comment_id}
            c={c}
            postId={postId}
            onDelete={(id, onDone) => { del.reset(); setDeleting({ id, onDone }) }}
            onReport={setReportId}
            onEdit={(id, content) => edit.mutateAsync({ id, content })}
          />
        ))}
      </div>
      {/* Chế độ mở rộng (trang chi tiết hoặc feed đã expand): nút tải trang bình luận tiếp theo inline */}
      {!collapsed && comments.hasNextPage && (
        <button
          className="text-sm font-semibold text-textMuted hover:underline"
          onClick={() => comments.fetchNextPage()}
          disabled={comments.isFetchingNextPage}
        >
          {comments.isFetchingNextPage ? 'Đang tải...' : 'Xem thêm bình luận'}
        </button>
      )}
      {/* Preview trong feed: bấm là mở rộng inline ngay tại chỗ — kiểu Facebook, không nhảy sang trang chi tiết */}
      {hasMore && (
        <button
          className="block text-sm font-semibold text-textMuted hover:underline"
          onClick={() => {
            setExpanded(true)
            if (comments.hasNextPage && !comments.isFetchingNextPage) comments.fetchNextPage()
          }}
        >
          Xem thêm bình luận
        </button>
      )}

      {/* input ở cuối như Facebook */}
      {inputRow}

      {deleting && (
        <ConfirmModal title="Xoá bình luận?" confirmLabel="Xoá" pending={del.isPending} error={del.error} onConfirm={() => del.mutate(deleting)} onClose={() => setDeleting(null)}>
          <p className="text-textMuted">Bình luận đã xoá không khôi phục được.</p>
        </ConfirmModal>
      )}

      {reportId !== null && (
        <ReportModal open onClose={() => setReportId(null)} targetType="COMMENT" targetId={reportId} />
      )}
    </div>
  )
}
