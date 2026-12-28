import { useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { badgeApi, blockApi, followApi, friendApi, postApi, userApi } from '@/api/endpoints'
import type { CursorPage, FollowUser, Profile } from '@/api/types'
import { useAuthStore } from '@/store/auth'
import PostCard from '@/components/PostCard'
import PostComposer from '@/components/PostComposer'
import ReportModal from '@/components/ReportModal'
import { Avatar, ConfirmModal, EmptyState, ErrorBox, Modal, Spinner, timeAgo , resolveMediaUrl, ROLE_LABELS } from '@/components/ui'
import { openDirectChat } from '@/lib/directChat'
import { previewUrl, uploadImages, validateImages } from '@/lib/upload'
import { useInfiniteScroll } from '@/lib/infiniteScroll'
import { toast } from '@/lib/toast'
import { Award, FileText, ImagePlus, MessageCircle, Pencil } from 'lucide-react'

// Lời mời đang chờ không cho biết ai gửi: có trong danh sách nhận được thì là họ mời mình
async function invitedMe(userId: number): Promise<boolean> {
  let after: string | number | null = null
  for (let i = 0; i < 5; i++) {
    const page = await friendApi.received(after, 50)
    if (page.items.some((r) => ((r as unknown as { requester?: { user_id: number } }).requester ?? r.user)?.user_id === userId)) return true
    if (!page.pagination?.has_next || page.pagination.after == null) return false
    after = page.pagination.after
  }
  return false
}

// Nút hành động quan hệ trên profile người khác (BF-07)
function RelationActions({ userId }: { userId: number }) {
  const qc = useQueryClient()
  const navigate = useNavigate()
  const [reportOpen, setReportOpen] = useState(false)

  const stats = useQuery({ queryKey: ['rel-stats', userId], queryFn: () => followApi.stats(userId) })
  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ['rel-stats', userId] })
    qc.invalidateQueries({ queryKey: ['profile'] })
    for (const k of ['friends', 'friend-req', 'following', 'blocked']) qc.invalidateQueries({ queryKey: [k] })
  }
  const onError = (e: Error) => {
    toast(e.message, 'error')
    invalidate()
  }
  const [asking, setAsking] = useState<'unfriend' | 'block' | null>(null)
  const pending = stats.data?.relationship_with_me.friend_request_status === 'PENDING' && !stats.data.relationship_with_me.friend
  const incoming = useQuery({ queryKey: ['friend-req', 'from', userId], queryFn: () => invitedMe(userId), enabled: pending })

  const sendReq = useMutation({ mutationFn: () => friendApi.request(userId), onSuccess: invalidate, onError })
  const acceptReq = useMutation({ mutationFn: () => friendApi.accept(userId), onSuccess: invalidate, onError })
  const declineReq = useMutation({ mutationFn: () => friendApi.decline(userId), onSuccess: invalidate, onError })
  const unfriend = useMutation({ mutationFn: () => friendApi.unfriend(userId), onSuccess: () => { setAsking(null); invalidate() } })
  const cancelReq = useMutation({ mutationFn: () => friendApi.cancelRequest(userId), onSuccess: invalidate, onError })
  const follow = useMutation({ mutationFn: () => followApi.follow(userId), onSuccess: invalidate, onError })
  const unfollow = useMutation({ mutationFn: () => followApi.unfollow(userId), onSuccess: invalidate, onError })
  const block = useMutation({ mutationFn: () => blockApi.block(userId), onSuccess: () => { setAsking(null); invalidate() } })
  const unblock = useMutation({ mutationFn: () => blockApi.unblock(userId), onSuccess: invalidate, onError })
  const chat = useMutation({
    mutationFn: () => openDirectChat(userId),
    onSuccess: (conversationId) => navigate(`/messages/${conversationId}`),
  })
  if (stats.isPending) return <Spinner label="" />
  if (stats.isError) return null
  const r = stats.data.relationship_with_me
  const busy =
    sendReq.isPending || acceptReq.isPending || unfriend.isPending || follow.isPending ||
    unfollow.isPending || block.isPending || unblock.isPending || chat.isPending || declineReq.isPending || cancelReq.isPending

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        {r.friend ? (
          <button className="btn-ghost" disabled={busy} onClick={() => { unfriend.reset(); setAsking('unfriend') }}>Huỷ kết bạn</button>
        ) : !pending ? (
          <button className="btn-primary" disabled={busy} onClick={() => sendReq.mutate()}>+ Kết bạn</button>
        ) : incoming.isPending ? (
          <button className="btn-ghost" disabled>Đang tải lời mời...</button>
        ) : incoming.data ? (
          <>
            <button className="btn-primary" disabled={busy} onClick={() => acceptReq.mutate()}>Chấp nhận kết bạn</button>
            <button className="btn-ghost" disabled={busy} onClick={() => declineReq.mutate()}>Từ chối</button>
          </>
        ) : (
          <button className="btn-ghost" disabled={busy} onClick={() => cancelReq.mutate()}>Thu hồi lời mời</button>
        )}

        {r.following ? (
          <button className="btn-ghost" disabled={busy} onClick={() => unfollow.mutate()}>Bỏ theo dõi</button>
        ) : (
          <button className="btn-ghost" disabled={busy} onClick={() => follow.mutate()}>Theo dõi</button>
        )}

        <button className="btn-ghost" disabled={busy} onClick={() => chat.mutate()}><MessageCircle size={16} className="mr-1" />Nhắn tin</button>

        {r.blocked ? (
          <button className="btn-ghost text-danger" disabled={busy} onClick={() => unblock.mutate()}>Bỏ chặn</button>
        ) : (
          <button className="btn-ghost text-danger" disabled={busy} onClick={() => { block.reset(); setAsking('block') }}>Chặn</button>
        )}
        <button className="btn-ghost" onClick={() => setReportOpen(true)}>Báo cáo</button>
      </div>
      {chat.isError && <p className="error-text">{(chat.error as Error).message}</p>}
      {asking && (
        <ConfirmModal
          title={asking === 'block' ? 'Chặn người dùng?' : 'Huỷ kết bạn?'}
          confirmLabel={asking === 'block' ? 'Chặn' : 'Huỷ kết bạn'}
          pending={block.isPending || unfriend.isPending}
          error={asking === 'block' ? block.error : unfriend.error}
          onConfirm={() => (asking === 'block' ? block.mutate() : unfriend.mutate())}
          onClose={() => setAsking(null)}
        >
          <p className="text-textMuted">
            {asking === 'block'
              ? 'Hai người sẽ không thấy nhau: bài viết, tin nhắn và lời mời đều bị ẩn hai chiều.'
              : 'Muốn kết bạn lại phải gửi lời mời mới.'}
          </p>
        </ConfirmModal>
      )}
      <ReportModal open={reportOpen} onClose={() => setReportOpen(false)} targetType="USER" targetId={userId} />
    </div>
  )
}

// Modal danh sách followers/following của chính mình (GET /follows/followers|following)
function FollowListModal({ tab, onClose }: { tab: 'followers' | 'following'; onClose: () => void }) {
  const q = useInfiniteQuery({
    queryKey: ['follow-list', tab],
    queryFn: ({ pageParam }): Promise<CursorPage<FollowUser>> =>
      tab === 'followers' ? followApi.followers(pageParam, 20) : followApi.following(pageParam, 20),
    initialPageParam: null as string | number | null,
    getNextPageParam: (last) => (last.pagination.has_next ? last.pagination.after : undefined),
  })
  const items = q.data?.pages.flatMap((p) => p.items) ?? []
  return (
    <Modal open onClose={onClose} title={tab === 'followers' ? 'Người theo dõi' : 'Đang theo dõi'}>
      {q.isPending && <Spinner />}
      {q.isError && <ErrorBox error={q.error} onRetry={() => q.refetch()} />}
      {q.isSuccess && items.length === 0 && <EmptyState>Chưa có ai.</EmptyState>}
      <div className="max-h-80 overflow-y-auto space-y-1">
        {items.map((u) => (
          <Link
            key={u.user_id}
            to={`/users/${u.user_id}`}
            onClick={onClose}
            className="flex items-center gap-3 rounded-md px-2 py-2 hover:bg-hoverBg"
          >
            <Avatar src={u.avatar_url} frame={u.frame_url} name={u.full_name} size={36} />
            <div className="min-w-0">
              <div className="text-sm font-semibold truncate">{u.full_name}</div>
              <div className="text-xs text-textMuted truncate">
                {u.code}
                {u.school_faculty ? ` · ${u.school_faculty}` : ''}
              </div>
            </div>
            {u.friend && <span className="ml-auto text-xs text-success">Bạn bè</span>}
          </Link>
        ))}
      </div>
      {q.hasNextPage && (
        <button
          className="btn-ghost w-full text-sm"
          onClick={() => q.fetchNextPage()}
          disabled={q.isFetchingNextPage}
        >
          {q.isFetchingNextPage ? 'Đang tải...' : 'Tải thêm'}
        </button>
      )}
    </Modal>
  )
}

// Modal sửa hồ sơ của chính mình: tên, bio, avatar + cover (upload qua presign/upload trực tiếp)
function EditProfileModal({ profile, open, onClose }: { profile: Profile; open: boolean; onClose: () => void }) {
  const qc = useQueryClient()
  const [fullName, setFullName] = useState(profile.full_name)
  const [bio, setBio] = useState(profile.bio ?? '')
  const [avatarFile, setAvatarFile] = useState<File | null>(null)
  const [coverFile, setCoverFile] = useState<File | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const avatarRef = useRef<HTMLInputElement>(null)
  const coverRef = useRef<HTMLInputElement>(null)

  // Chặn tệp sai loại hoặc quá lớn ngay khi chọn, thay vì tải lên rồi mới hỏng
  function pick(e: React.ChangeEvent<HTMLInputElement>, set: (f: File) => void) {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (!f) return
    const msg = validateImages([f], 1)
    setError(msg)
    if (!msg) set(f)
  }

  async function save() {
    if (!fullName.trim()) return setError('Vui lòng nhập họ tên.')
    setSaving(true)
    setError(null)
    try {
      const body: { full_name: string; bio: string; avatar_url?: string; cover_url?: string } = {
        full_name: fullName.trim(),
        bio: bio.trim(),
      }
      if (avatarFile) body.avatar_url = (await uploadImages([avatarFile], 'AVATAR'))[0]
      if (coverFile) body.cover_url = (await uploadImages([coverFile], 'COVER'))[0]
      const updated = await userApi.updateMe(body)
      // Đồng bộ avatar vào auth store -> header cập nhật ngay
      const s = useAuthStore.getState()
      if (s.user && s.accessToken) {
        s.setAuth({ ...s.user, avatar_url: updated.avatar_url ?? s.user.avatar_url, cover_url: updated.cover_url ?? s.user.cover_url }, s.accessToken, s.refreshToken)
      }
      qc.invalidateQueries({ queryKey: ['profile'] })
      toast('Đã cập nhật hồ sơ', 'success')
      onClose()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setSaving(false)
    }
  }

  const avatarPreview = avatarFile ? previewUrl(avatarFile) : profile.avatar_url
  const coverPreview = coverFile ? previewUrl(coverFile) : resolveMediaUrl(profile.cover_url)

  return (
    <Modal open={open} onClose={onClose} title="Chỉnh sửa hồ sơ">
      <div className="space-y-4">
        <div
          className="h-24 rounded-md bg-primary/20 bg-cover bg-center relative"
          style={coverPreview ? { backgroundImage: `url("${coverPreview}")` } : {}}
        >
          <button
            className="absolute bottom-2 right-2 btn-ghost text-xs !py-1 !px-2 bg-surface/80"
            onClick={() => coverRef.current?.click()}
          >
            <ImagePlus size={13} className="inline mr-1 -mt-0.5" />Ảnh bìa
          </button>
        </div>
        <div className="flex items-center gap-3">
          <Avatar src={avatarPreview} name={fullName} size={64} />
          <button className="btn-ghost text-sm" onClick={() => avatarRef.current?.click()}>
            <ImagePlus size={14} className="inline mr-1 -mt-0.5" />Đổi ảnh đại diện
          </button>
        </div>
        <input ref={avatarRef} type="file" accept="image/*" hidden onChange={(e) => pick(e, setAvatarFile)} />
        <input ref={coverRef} type="file" accept="image/*" hidden onChange={(e) => pick(e, setCoverFile)} />
        <div>
          <label className="label" htmlFor="profile-page-1">Họ tên *</label>
          <input id="profile-page-1" className="input" maxLength={100} value={fullName} onChange={(e) => setFullName(e.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor="profile-page-2">Giới thiệu</label>
          <textarea id="profile-page-2" className="input" rows={3} maxLength={500} value={bio} onChange={(e) => setBio(e.target.value)} placeholder="Vài dòng về bạn..." />
        </div>
        {error && <p className="error-text">{error}</p>}
        <div className="flex justify-end gap-2">
          <button className="btn-ghost" onClick={onClose} disabled={saving}>Huỷ</button>
          <button className="btn-primary" onClick={save} disabled={saving}>
            {saving ? 'Đang lưu...' : 'Lưu thay đổi'}
          </button>
        </div>
      </div>
    </Modal>
  )
}

// Phiên đề xuất trên trang cá nhân của mình. Backend chặn xem của người khác (403) nên chỉ gọi khi là mình.
function ProfileSessions({ userId }: { userId: number }) {
  const q = useInfiniteQuery({
    queryKey: ['user-sessions', userId],
    queryFn: ({ pageParam }) => userApi.sessions(userId, pageParam as number | null, 10),
    initialPageParam: null as number | null,
    getNextPageParam: (last) =>
      last.pagination?.has_next && last.pagination.after != null ? Number(last.pagination.after) : undefined,
  })
  const sentinel = useInfiniteScroll(q)
  const items = q.data?.pages.flatMap((p) => p.contents) ?? []

  if (q.isPending) return <Spinner />
  if (q.isError || items.length === 0) return null

  return (
    <>
      <h2 className="font-semibold">Phiên câu hỏi</h2>
      {items.map((s) => {
        const resolved = s.status === 'RESOLVED'
        const to = resolved ? `/sessions/${s.session_id}/practice` : `/questions/my-submissions/${s.session_id}`
        const title = (s as { title?: string | null }).title || `Phiên #${s.session_id}`
        const inner = (
          <>
            <div className="flex items-center gap-2">
              <span className="font-semibold text-sm truncate">{title}</span>
              {s.status && (
                <span className={`text-xs shrink-0 ${resolved ? 'text-success' : 'text-textMuted'}`}>
                  {resolved ? 'Đã duyệt' : s.status === 'PENDING' ? 'Chờ duyệt' : 'Đang duyệt'}
                </span>
              )}
              <span className="text-xs text-textMuted ml-auto shrink-0">
                {(s.questions_count ?? s.question_counts ?? 0)} câu · {timeAgo(s.created_at)}
              </span>
            </div>
            <div className="text-xs text-textMuted">{s.subject_name}</div>
          </>
        )
        return (
          <Link key={s.session_id} to={to} className="card block hover:bg-hoverBg/50 space-y-1">
            {inner}
          </Link>
        )
      })}
      <div ref={sentinel} className="py-1 flex justify-center">
        {q.isFetchingNextPage && <Spinner label="" />}
      </div>
    </>
  )
}

// Mỗi người một bản riêng: chuyển từ trang người này sang người khác không giữ lại tab và hộp thoại cũ
export default function ProfilePage() {
  const { userId } = useParams()
  return <ProfileView key={userId ?? 'me'} userId={userId} />
}

function ProfileView({ userId }: { userId?: string }) {
  const me = useAuthStore((s) => s.user)
  const isMe = !userId || Number(userId) === me?.user_id

  const profile = useQuery({
    queryKey: ['profile', isMe ? 'me' : userId],
    queryFn: () => (isMe ? userApi.me() : userApi.byId(userId!)),
  })

  const [editOpen, setEditOpen] = useState(false)
  const [followTab, setFollowTab] = useState<'followers' | 'following' | null>(null)
  const [tab, setTab] = useState<'posts' | 'intro' | 'friends'>('posts')
  const friends = useQuery({
    queryKey: ['friends', 'me', userId],
    queryFn: () => friendApi.list(null, 50),
    enabled: tab === 'friends' && isMe,
  })

  const badges = useQuery({
    queryKey: ['badges', isMe ? 'me' : userId],
    queryFn: () => (isMe ? badgeApi.me() : badgeApi.ofUser(userId!)),
  })

  const posts = useInfiniteQuery({
    queryKey: ['my-posts', isMe ? 'me' : userId],
    queryFn: ({ pageParam }) => (isMe ? postApi.mine(pageParam) : postApi.ofUser(userId!, pageParam)),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => (last.pagination.has_next ? last.pagination.after : undefined),
  })
  const sentinel = useInfiniteScroll(posts)

  if (profile.isPending) return <Spinner />
  if (profile.isError) return <ErrorBox error={profile.error} onRetry={() => profile.refetch()} />
  const p = profile.data
  const items = posts.data?.pages.flatMap((pg) => pg.items) ?? []

  const stats: [string, number | string][] = [
    ['Bạn bè', p.friends_count],
    ['Người theo dõi', p.followers_count],
    ['Đang theo dõi', p.following_count],
    ['Câu hỏi đề xuất', p.total_proposed_questions],
    ['Điểm', p.gamification_points],
    ['Huy hiệu', p.badges_count],
  ]

  const tabs = [
    { key: 'posts' as const, label: 'Bài viết' },
    { key: 'intro' as const, label: 'Giới thiệu' },
    ...(isMe ? [{ key: 'friends' as const, label: 'Bạn bè' }] : []),
  ]

  return (
    <div className="pb-24 lg:pb-6 space-y-4">
      {/* Header kiểu FB: cover 16:6 + avatar 168 + tab bar */}
      <div className="bg-surface shadow-[0_1px_2px_rgba(0,0,0,0.1)]">
       <div className="mx-auto max-w-[1095px]">
        <div
          className="aspect-[16/6] max-h-[400px] w-full lg:rounded-b-lg bg-secondaryBtn bg-cover bg-center"
          style={p.cover_url ? { backgroundImage: `url("${resolveMediaUrl(p.cover_url)}")` } : {}}
        />
        <div className="px-4 sm:px-8">
          <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-end gap-3 sm:gap-4 -mt-12 sm:-mt-9 pb-4 border-b border-border">
            <div className={`rounded-full ring-4 ring-surface w-fit ${p.frame_url ? 'mx-3 mb-3 sm:mr-5' : ''}`}>
              <Avatar src={p.avatar_url} frame={p.frame_url} name={p.full_name} size={168} />
            </div>
            <div className="flex-1 min-w-0 sm:pb-1">
              <h1 className="text-3xl font-bold">{p.full_name}</h1>
              <p className="text-[15px] text-textMuted">
                {p.friends_count} bạn bè ·{' '}
                {isMe ? (
                  <button className="hover:underline" onClick={() => setFollowTab('followers')}>
                    {p.followers_count} người theo dõi
                  </button>
                ) : (
                  `${p.followers_count} người theo dõi`
                )}
                {isMe ? (
                  <>
                    {' · '}
                    <button className="hover:underline" onClick={() => setFollowTab('following')}>
                      {p.following_count} đang theo dõi
                    </button>
                  </>
                ) : (
                  ` · ${p.following_count} đang theo dõi`
                )}
              </p>
              <p className="text-sm text-textMuted">
                {ROLE_LABELS[p.role as string] ?? p.role} · {p.student_lecturer_code}
                {p.school_faculty ? ` · ${p.school_faculty}` : ''}
              </p>
            </div>
            <div className={isMe ? 'shrink-0 sm:pb-1' : 'w-full'}>
              {isMe ? (
                <button className="btn-secondary" onClick={() => setEditOpen(true)}>
                  <Pencil size={14} className="inline mr-1.5 -mt-0.5" />Chỉnh sửa trang cá nhân
                </button>
              ) : (
                <RelationActions userId={Number(userId)} />
              )}
            </div>
          </div>
          {/* Tab bar gạch chân xanh kiểu FB */}
          <nav className="flex gap-1">
            {tabs.map((t) => (
              <button
                key={t.key}
                className={`px-4 py-3 font-semibold text-[15px] border-b-[3px] -mb-px transition-colors duration-150 rounded-t-md ${
                  tab === t.key ? 'border-primary text-primary' : 'border-transparent text-textMuted hover:bg-hoverBg'
                }`}
                onClick={() => setTab(t.key)}
              >
                {t.label}
              </button>
            ))}
          </nav>
        </div>
       </div>
      </div>

      <div className="mx-auto max-w-[1095px] px-4 space-y-4">

      {tab === 'posts' && (
        <div className="grid lg:grid-cols-[360px_1fr] gap-4 items-start">
          {/* Cột trái: Giới thiệu + huy hiệu */}
          <div className="space-y-4">
            <div className="card space-y-2">
              <h3 className="text-lg font-bold">Giới thiệu</h3>
              {p.bio && <p className="text-sm">{p.bio}</p>}
              {p.school_faculty && <p className="text-sm text-textMuted">Học tại {p.school_faculty}</p>}
              {p.major && <p className="text-sm text-textMuted">Ngành {p.major}</p>}
              {p.email && <p className="text-sm text-textMuted">{p.email}</p>}
              <p className="text-sm text-textMuted">
                {p.gamification_points} điểm · {p.total_proposed_questions} câu hỏi đề xuất · {p.badges_count} huy hiệu
              </p>
            </div>
            {badges.data && badges.data.length > 0 && (
              <div className="card">
                <h3 className="text-lg font-bold mb-2">Huy hiệu</h3>
                <div className="grid grid-cols-3 gap-2">
                  {badges.data.slice(0, 9).map((b) => (
                    <div key={b.badge_id} title={`${b.name} — ${b.description}`} className="text-center">
                      {b.icon_url ? (
                        <img src={resolveMediaUrl(b.icon_url) ?? ''} alt="" className="w-12 h-12 mx-auto object-contain" />
                      ) : (
                        <Award size={42} className="mx-auto text-warningText" />
                      )}
                      <div className="text-[11px] font-medium mt-1 truncate">{b.name}</div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Cột phải: composer + phiên/câu hỏi + bài viết */}
          <div className="space-y-4 min-w-0">
            {isMe && <PostComposer />}
            {isMe && <ProfileSessions userId={p.user_id} />}
            {posts.isPending && <Spinner />}
            {posts.isError && <ErrorBox error={posts.error} onRetry={() => posts.refetch()} />}
            {posts.isSuccess && items.length === 0 && (
              <EmptyState icon={<FileText size={32} />}>Chưa có bài viết nào.</EmptyState>
            )}
            {items.map((post) => (
              <PostCard key={post.post_id} post={post} showComments />
            ))}
            <div ref={sentinel} className="py-2 flex justify-center">
              {posts.isFetchingNextPage && <Spinner label="" />}
            </div>
          </div>
        </div>
      )}

      {tab === 'intro' && (
        <div className="card space-y-4">
          <h3 className="text-lg font-bold">Giới thiệu</h3>
          {p.bio && <p className="text-sm">{p.bio}</p>}
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 text-center">
            {stats.map(([label, val]) => (
              <div key={label} className="bg-bg rounded-md py-2">
                <div className="font-semibold">{val}</div>
                <div className="text-xs text-textMuted">{label}</div>
              </div>
            ))}
          </div>
          {badges.data && badges.data.length > 0 && (
            <div>
              <div className="text-sm font-semibold mb-2">Huy hiệu</div>
              <div className="flex flex-wrap gap-2">
                {badges.data.map((b) => (
                  <div
                    key={b.badge_id}
                    title={`${b.name} — ${b.description}`}
                    className="flex items-center gap-2 bg-bg rounded-md px-2 py-1.5"
                  >
                    {b.icon_url ? (
                      <img src={resolveMediaUrl(b.icon_url) ?? ''} alt="" className="w-7 h-7 object-contain" />
                    ) : (
                      <Award size={22} className="text-warningText" />
                    )}
                    <div>
                      <div className="text-xs font-semibold">{b.name}</div>
                      <div className="text-[10px] text-textMuted">{{ BRONZE: 'Đồng', SILVER: 'Bạc', GOLD: 'Vàng', PLATINUM: 'Bạch kim' }[b.badge_tier] ?? b.badge_tier}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
          {isMe && <ProfileSessions userId={p.user_id} />}
        </div>
      )}

      {tab === 'friends' && isMe && (
        <div className="card">
          <h3 className="text-lg font-bold mb-3">Bạn bè · {p.friends_count}</h3>
          {friends.isPending && <Spinner />}
          {friends.isError && <ErrorBox error={friends.error} onRetry={() => friends.refetch()} />}
          {friends.isSuccess && friends.data.items.length === 0 && (
            <EmptyState>Chưa có bạn bè nào.</EmptyState>
          )}
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
            {friends.data?.items.map((f) => (
              <Link key={f.user_id} to={`/users/${f.user_id}`} className="rounded-lg border border-border overflow-hidden hover:shadow-md transition">
                {f.avatar_url ? (
                  <img src={resolveMediaUrl(f.avatar_url) ?? ''} alt="" className="w-full aspect-square object-cover" />
                ) : (
                  <div className="w-full aspect-square bg-primary/10 text-primary flex items-center justify-center text-4xl font-bold">
                    {f.full_name?.[0]?.toUpperCase()}
                  </div>
                )}
                <div className="p-2 text-sm font-semibold truncate">{f.full_name}</div>
              </Link>
            ))}
          </div>
          {friends.data?.pagination?.has_next && <Link to="/friends" className="btn-ghost w-full mt-3">Xem tất cả bạn bè</Link>}
        </div>
      )}

      </div>

      {isMe && editOpen && <EditProfileModal profile={p} open={editOpen} onClose={() => setEditOpen(false)} />}
      {isMe && followTab && <FollowListModal tab={followTab} onClose={() => setFollowTab(null)} />}
    </div>
  )
}
