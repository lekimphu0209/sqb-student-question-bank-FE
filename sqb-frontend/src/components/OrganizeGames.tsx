import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Bug, Library, Swords, Users, type LucideIcon } from 'lucide-react'
import { classApi, postApi, sessionApi } from '@/api/endpoints'
import { CardSkeleton, EmptyState, ErrorBox, Modal, timeAgo } from '@/components/ui'
import RichText from '@/components/RichText'
import { INVITE_PREFIX, publicOrigin } from '@/lib/gameInvite'
import { toast } from '@/lib/toast'

type Kind = 'quiz' | 'participants' | 'bank' | 'errors'
const KINDS: { key: Kind; name: string; desc: string; Icon: LucideIcon; needs: 'session' | 'class' }[] = [
  { key: 'quiz', name: 'Thử thách trả lời', desc: 'Sinh viên làm một bộ câu hỏi đã duyệt, hệ thống chấm ngay.', Icon: Swords, needs: 'session' },
  { key: 'participants', name: 'Đoán số bạn nộp bài', desc: 'Đoán bao nhiêu bạn trong lớp nộp câu hỏi ngày mai. Chốt trước 22:00.', Icon: Users, needs: 'class' },
  { key: 'bank', name: 'Đoán quy mô ngân hàng', desc: 'Đoán tổng số câu của môn cuối kỳ. Mỗi người đoán một lần.', Icon: Library, needs: 'class' },
  { key: 'errors', name: 'Thợ săn lỗi', desc: 'Tìm và báo câu hỏi sai trong một bộ câu hỏi đã duyệt.', Icon: Bug, needs: 'session' },
]
const MESSAGE_MAX = 200

export default function OrganizeGames() {
  const qc = useQueryClient()
  const [kind, setKind] = useState<Kind>('quiz')
  const [target, setTarget] = useState<number | ''>('')
  const [deadline, setDeadline] = useState('')
  const [message, setMessage] = useState('')
  const [confirm, setConfirm] = useState(false)
  const [ending, setEnding] = useState<number | null>(null)
  const game = KINDS.find((k) => k.key === kind)!

  const classes = useQuery({ queryKey: ['my-classes'], queryFn: classApi.myClasses })
  const sets = useQuery({ queryKey: ['organize-sets'], queryFn: () => sessionApi.practiceCatalog(null, 50) })
  const mine = useInfiniteQuery({
    queryKey: ['my-game-invites'],
    queryFn: ({ pageParam }) => postApi.mine(pageParam, 20),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => (last.pagination?.has_next ? String(last.pagination.after) : undefined),
  })
  const invites = mine.data?.pages.flatMap((p) => p.items ?? []).filter((p) => p.content?.startsWith(INVITE_PREFIX)) ?? []

  const source = game.needs === 'class' ? classes : sets
  const options = game.needs === 'class'
    ? (classes.data ?? []).map((c) => ({ id: c.course_class_id, label: `${c.class_code} · ${c.subject_name}` }))
    : (sets.data?.contents ?? []).map((s) => ({ id: s.session_id, label: `${s.title || `Phiên #${s.session_id}`} · ${s.subject_code} · ${s.question_counts} câu` }))

  const content = useMemo(() => {
    if (!target) return ''
    const cls = classes.data?.find((c) => c.course_class_id === target)
    const set = sets.data?.contents?.find((s) => s.session_id === target)
    const path = game.needs === 'session'
      ? `/sessions/${target}/practice`
      : kind === 'bank' ? `/games?tab=play&subject=${cls?.subject_id ?? ''}` : `/games?tab=play&class=${target}`
    return [
      `${INVITE_PREFIX}: ${game.name}`,
      cls ? `Lớp ${cls.class_code} · ${cls.subject_name}` : set ? `${(set.title || `Phiên #${set.session_id}`).slice(0, 80)} · ${set.subject_name}` : '',
      deadline ? `Hạn chơi: ${new Date(deadline).toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' })}` : '',
      `Vào chơi: ${publicOrigin()}${path}`,
      message.trim(),
    ].filter(Boolean).join('\n')
  }, [target, kind, game, classes.data, sets.data, deadline, message])

  const past = !!deadline && new Date(deadline).getTime() <= Date.now()

  const publish = useMutation({
    mutationFn: () => postApi.create({ content, visibility: 'PUBLIC', post_type: 'SOCIAL_POST' }),
    onSuccess: () => {
      toast('Đã đăng lời mời chơi', 'success')
      setConfirm(false)
      setTarget('')
      setMessage('')
      setDeadline('')
      qc.invalidateQueries({ queryKey: ['my-game-invites'] })
      qc.invalidateQueries({ queryKey: ['feed'] })
    },
    onError: (e: Error) => toast(e.message, 'error'),
  })
  const end = useMutation({
    mutationFn: (id: number) => postApi.remove(id),
    onSuccess: () => {
      toast('Đã gỡ lời mời', 'success')
      setEnding(null)
      qc.invalidateQueries({ queryKey: ['my-game-invites'] })
      qc.invalidateQueries({ queryKey: ['feed'] })
    },
    onError: (e: Error) => toast(e.message, 'error'),
  })

  return (
    <>
      <section className="card space-y-4">
        <div>
          <h2 className="font-semibold text-lg">Tổ chức minigame mới</h2>
          <p className="text-sm text-textMuted">Chọn trò và đối tượng. Lời mời được đăng lên bảng tin, sinh viên bấm liên kết để vào chơi.</p>
        </div>
        <div role="radiogroup" aria-label="Loại minigame" className="grid sm:grid-cols-2 gap-2">
          {KINDS.map((k) => (
            <button
              key={k.key} type="button" role="radio" aria-checked={kind === k.key}
              className={`flex gap-3 text-left rounded-lg border p-3 transition-colors ${kind === k.key ? 'border-primary bg-primary/5' : 'border-border hover:bg-hoverBg'}`}
              onClick={() => { setKind(k.key); if (k.needs !== game.needs) setTarget('') }}
            >
              <k.Icon size={20} className="text-primary shrink-0 mt-0.5" />
              <span>
                <span className="block text-sm font-semibold">{k.name}</span>
                <span className="block text-xs text-textMuted">{k.desc}</span>
              </span>
            </button>
          ))}
        </div>
        {source.isError && <ErrorBox error={source.error} onRetry={() => source.refetch()} />}
        <div className="grid sm:grid-cols-2 gap-3">
          <label className="block">
            <span className="label">{game.needs === 'class' ? 'Lớp học phần' : 'Bộ câu hỏi'} *</span>
            <select className="input" value={target} disabled={source.isPending} onChange={(e) => setTarget(Number(e.target.value) || '')}>
              <option value="">{source.isPending ? 'Đang tải...' : options.length ? 'Chọn...' : 'Chưa có mục nào'}</option>
              {options.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
            </select>
          </label>
          <label className="block">
            <span className="label">Hạn chơi (tuỳ chọn)</span>
            <input type="datetime-local" className="input" value={deadline} onChange={(e) => setDeadline(e.target.value)} />
          </label>
        </div>
        {past && <p className="error-text">Hạn chơi phải ở tương lai.</p>}
        <label className="block">
          <span className="label">Lời nhắn (tuỳ chọn, tối đa {MESSAGE_MAX} ký tự)</span>
          <textarea className="input min-h-[70px]" maxLength={MESSAGE_MAX} value={message} onChange={(e) => setMessage(e.target.value)} />
        </label>
        <button className="btn-primary w-full" disabled={!content || past} onClick={() => setConfirm(true)}>Xem trước và đăng</button>
      </section>

      <h2 className="font-semibold">Minigame bạn đã tổ chức</h2>
      {mine.isPending && <CardSkeleton />}
      {mine.isError && <ErrorBox error={mine.error} onRetry={() => mine.refetch()} />}
      {mine.isSuccess && invites.length === 0 && <EmptyState>Bạn chưa đăng lời mời nào.</EmptyState>}
      {invites.map((p) => (
        <div key={p.post_id} className="card space-y-2">
          <p className="text-sm whitespace-pre-wrap [overflow-wrap:anywhere]"><RichText text={p.content} /></p>
          <div className="flex flex-wrap items-center gap-3 text-xs text-textMuted">
            <span>{timeAgo(p.created_at)} · {p.react_count} cảm xúc · {p.comment_count} bình luận</span>
            <Link className="btn-ghost ml-auto" to={`/posts/${p.post_id}`}>Xem bài</Link>
            <button className="btn-ghost text-danger" onClick={() => setEnding(p.post_id)}>Gỡ lời mời</button>
          </div>
        </div>
      ))}
      {mine.hasNextPage && (
        <button className="btn-ghost w-full" disabled={mine.isFetchingNextPage} onClick={() => mine.fetchNextPage()}>Tìm trong bài cũ hơn</button>
      )}

      <Modal open={confirm} onClose={() => setConfirm(false)} title="Đăng lời mời chơi?">
        <p className="text-sm text-textMuted">Bài sẽ hiện công khai trên bảng tin:</p>
        <div className="rounded-lg bg-bg p-3 text-sm whitespace-pre-wrap [overflow-wrap:anywhere]">{content}</div>
        <div className="flex justify-end gap-2">
          <button className="btn-ghost" onClick={() => setConfirm(false)}>Huỷ</button>
          <button className="btn-primary" disabled={publish.isPending} onClick={() => publish.mutate()}>{publish.isPending ? 'Đang đăng...' : 'Đăng'}</button>
        </div>
      </Modal>
      <Modal open={ending != null} onClose={() => setEnding(null)} title="Gỡ lời mời?">
        <p className="text-sm text-textMuted">Bài mời sẽ bị xoá khỏi bảng tin. Dự đoán và bài làm sinh viên đã nộp vẫn giữ nguyên.</p>
        <div className="flex justify-end gap-2">
          <button className="btn-ghost" onClick={() => setEnding(null)}>Huỷ</button>
          <button className="btn-primary !bg-dangerSolid" disabled={end.isPending} onClick={() => end.mutate(ending!)}>{end.isPending ? 'Đang gỡ...' : 'Gỡ'}</button>
        </div>
      </Modal>
    </>
  )
}
