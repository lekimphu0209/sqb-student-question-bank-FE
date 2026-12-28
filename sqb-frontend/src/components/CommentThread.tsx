import { useRef, useState } from 'react'
import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { ImagePlus, Pencil, Send, Trash2, X } from 'lucide-react'
import { commentApi } from '@/api/endpoints'
import type { Comment } from '@/api/types'
import { useAuthStore } from '@/store/auth'
import { applyEmotes, insertAtCursor } from '@/lib/emote'
import EmoteButton from '@/components/EmoteButton'
import { previewUrl, uploadImages, validateImages } from '@/lib/upload'
import { useSingleFlight } from '@/lib/singleFlight'
import { validateComment } from '@/lib/validation'
import { toast } from '@/lib/toast'
import { Avatar, ConfirmModal, ErrorBox, resolveMediaUrl, Spinner, timeAgo } from '@/components/ui'

function CommentRow({
  c,
  mine,
  busy,
  onDelete,
  onEdit,
}: {
  c: Comment
  mine: boolean
  busy: boolean
  onDelete: () => void
  onEdit: (content: string) => Promise<unknown>
}) {
  const [draft, setDraft] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  async function save() {
    const content = applyEmotes((draft ?? '').trim())
    if (!content || saving) return
    const msg = validateComment(content)
    if (msg) return setErr(msg)
    setSaving(true)
    setErr(null)
    try {
      await onEdit(content)
      setDraft(null)
    } catch (e) {
      setErr((e as Error).message)
    } finally {
      setSaving(false)
    }
  }
  return (
    <div className="flex gap-2">
      <Avatar src={c.author?.avatar_url} frame={c.author?.frame_url} name={c.author?.full_name ?? ''} size={26} />
      <div className="flex-1 min-w-0">
        <div className="text-xs">
          <span className="font-semibold">{c.author?.full_name ?? 'Người dùng'}</span>
          <span className="text-textMuted ml-2">{timeAgo(c.created_at)}</span>
        </div>
        {/* content rỗng là hợp lệ (comment chỉ có ảnh) — chỉ render khi có text */
        /* comment xoá/ẩn đã được lọc hẳn ở tầng list, không hiện placeholder ma nữa */}
        {draft !== null ? (
          <div className="mt-1 space-y-1">
            <div className="flex gap-2">
              <input className="input !py-1.5 text-sm" autoFocus aria-label="Nội dung sửa" value={draft} onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) void save(); if (e.key === 'Escape') setDraft(null) }} />
              <button className="btn-primary !px-3 text-sm shrink-0" disabled={!draft.trim() || saving} onClick={() => void save()}>{saving ? 'Đang lưu...' : 'Lưu'}</button>
              <button className="btn-ghost !px-3 text-sm shrink-0" disabled={saving} onClick={() => setDraft(null)}>Huỷ</button>
            </div>
            {err && <p className="error-text">{err}</p>}
          </div>
        ) : (
          c.content && <div className="text-sm break-words">{c.content}</div>
        )}
        {c.media_url && <img src={resolveMediaUrl(c.media_url) ?? ''} alt="" className="mt-1 max-h-40 rounded" />}
      </div>
      {mine && draft === null && (
        <button className="btn-ghost !p-1 text-textMuted self-start" onClick={() => { setErr(null); setDraft(c.content ?? '') }} aria-label="Sửa bình luận">
          <Pencil size={13} />
        </button>
      )}
      {mine && (
        <button
          className="btn-ghost !p-1 text-danger self-start"
          onClick={onDelete}
          disabled={busy}
          aria-label="Xoá bình luận"
        >
          <Trash2 size={13} />
        </button>
      )}
    </div>
  )
}

// Thread bình luận dùng chung cho QUESTION / SESSION (GET/POST/DELETE /comments)
export default function CommentThread({
  targetType,
  targetId,
}: {
  targetType: 'QUESTION' | 'SESSION'
  targetId: number
}) {
  const me = useAuthStore((s) => s.user)
  const qc = useQueryClient()
  const [text, setText] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const [deleting, setDeleting] = useState<number | null>(null)
  const list = useInfiniteQuery({
    queryKey: ['comments', targetType, targetId],
    queryFn: ({ pageParam }) => commentApi.list(targetType, targetId, pageParam),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => (last.pagination?.has_next ? (last.pagination.after as string | null) : undefined),
  })
  const invalidate = () => qc.invalidateQueries({ queryKey: ['comments', targetType, targetId] })
  const add = useMutation({
    mutationFn: useSingleFlight(async () => {
      const urls = file ? await uploadImages([file], 'COMMENT') : undefined
      return commentApi.create({
        target_type: targetType,
        target_id: targetId,
        content: applyEmotes(text.trim()),
        media_url: urls?.[0],
      })
    }),
    onSuccess: () => {
      setText('')
      setFile(null)
      setErr(null)
      invalidate()
    },
    onError: (e: Error) => setErr(e.message),
  })
  const edit = async (id: number, content: string) => {
    await commentApi.update(id, { content })
    invalidate()
  }
  const inputRef = useRef<HTMLInputElement>(null)
  const del = useMutation({
    mutationFn: (id: number) => commentApi.remove(id),
    onSuccess: () => {
      setDeleting(null)
      toast('Đã xoá bình luận', 'success')
      invalidate()
    },
  })
  function submit() {
    if ((!text.trim() && !file) || add.isPending) return
    const msg = text.trim() ? validateComment(text) : null
    if (msg) return setErr(msg)
    add.mutate()
  }
  // Lọc hẳn comment đã xoá/ẩn (backend soft-delete: author null, content bị thay thế) — khỏi UI như Facebook
  const visible = (c: Comment) => !c.hidden && !c.deleted && !!c.author
  const items = (list.data?.pages.flatMap((p) => p.items) ?? []).filter(visible)

  return (
    <div className="border-t border-border pt-3 space-y-2">
      {list.isPending && <Spinner label="" />}
      {list.isError && <ErrorBox error={list.error} onRetry={() => list.refetch()} />}
      {list.isSuccess && items.length === 0 && <p className="text-xs text-textMuted">Chưa có bình luận nào.</p>}
      {items.map((c) => (
        <div key={c.comment_id} className="space-y-2">
          <CommentRow
            c={c}
            mine={c.author?.user_id === me?.user_id}
            busy={del.isPending}
            onDelete={() => { del.reset(); setDeleting(c.comment_id) }}
            onEdit={(content) => edit(c.comment_id, content)}
          />
          {c.replies?.filter(visible).map((r) => (
            <div key={r.comment_id} className="ml-8">
              <CommentRow
                c={r}
                mine={r.author?.user_id === me?.user_id}
                busy={del.isPending}
                onDelete={() => { del.reset(); setDeleting(r.comment_id) }}
                onEdit={(content) => edit(r.comment_id, content)}
              />
            </div>
          ))}
        </div>
      ))}
      {list.hasNextPage && (
        <button className="text-sm font-semibold text-textMuted hover:underline" disabled={list.isFetchingNextPage} onClick={() => list.fetchNextPage()}>
          {list.isFetchingNextPage ? 'Đang tải...' : 'Xem thêm bình luận'}
        </button>
      )}
      {deleting !== null && (
        <ConfirmModal title="Xoá bình luận?" confirmLabel="Xoá" pending={del.isPending} error={del.error} onConfirm={() => del.mutate(deleting)} onClose={() => setDeleting(null)}>
          <p className="text-textMuted">Bình luận đã xoá không khôi phục được.</p>
        </ConfirmModal>
      )}
      {file && (
        <div className="relative inline-block">
          <img src={previewUrl(file)} alt="" className="h-16 rounded" />
          <button
            className="absolute -top-2 -right-2 w-5 h-5 rounded-full bg-surface border border-border text-textMuted flex items-center justify-center"
            onClick={() => setFile(null)}
            aria-label="Bỏ ảnh"
          >
            <X size={12} />
          </button>
        </div>
      )}
      <div className="flex gap-2 items-center">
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
            if (msg) setErr(msg)
            else setFile(f)
          }}
        />
        <button className="btn-ghost !p-2 text-textMuted" onClick={() => fileRef.current?.click()} aria-label="Đính kèm ảnh">
          <ImagePlus size={17} />
        </button>
        <EmoteButton className="btn-ghost !p-2 text-textMuted" onPick={(emoji) => { setText((t) => insertAtCursor(inputRef.current, t, emoji)); inputRef.current?.focus() }} />
        <input
          ref={inputRef}
          className="input !py-1.5 text-sm"
          placeholder="Viết bình luận..." aria-label="Viết bình luận"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && !e.nativeEvent.isComposing && submit()}
        />
        <button
          className="btn-primary !px-3"
          disabled={(!text.trim() && !file) || add.isPending}
          onClick={submit}
          aria-label="Gửi"
        >
          <Send size={15} />
        </button>
      </div>
      {err && <p className="error-text">{err}</p>}
    </div>
  )
}
