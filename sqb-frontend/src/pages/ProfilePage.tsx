import { useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { badgeApi, blockApi, followApi, friendApi, postApi, userApi } from '@/api/endpoints'
import { ApiError } from '@/api/client'
import type { CursorPage, FollowUser, Profile } from '@/api/types'
import { useAuthStore } from '@/store/auth'
import PostCard from '@/components/PostCard'
import PostComposer from '@/components/PostComposer'
import ReportModal from '@/components/ReportModal'
import { Avatar, Badge, EmptyState, ErrorBox, Modal, Spinner, timeAgo , resolveMediaUrl } from '@/components/ui'
import { openDirectChat } from '@/lib/directChat'
import { uploadImages } from '@/lib/upload'
import { useInfiniteScroll } from '@/lib/infiniteScroll'
import { toast } from '@/lib/toast'
import { Award, FileText, ImagePlus, MessageCircle, Pencil } from 'lucide-react'

// Nút hành động quan hệ trên profile người khác (BF-07)
function RelationActions({ userId }: { userId: number }) {
  const qc = useQueryClient()
  const navigate = useNavigate()
  const [reportOpen, setReportOpen] = useState(false)

  const stats = useQuery({ queryKey: ['rel-stats', userId], queryFn: () => followApi.stats(userId) })
  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ['rel-stats', userId] })
    qc.invalidateQueries({ queryKey: ['profile'] })
  }

  const sendReq = useMutation({ mutationFn: () => friendApi.request(userId), onSuccess: invalidate })
  const acceptReq = useMutation({ mutationFn: () => friendApi.accept(userId), onSuccess: invalidate })
  const declineReq = useMutation({ mutationFn: () => friendApi.decline(userId), onSuccess: invalidate })
  const unfriend = useMutation({ mutationFn: () => friendApi.unfriend(userId), onSuccess: invalidate })
  const follow = useMutation({ mutationFn: () => followApi.follow(userId), onSuccess: invalidate })
  const unfollow = useMutation({ mutationFn: () => followApi.unfollow(userId), onSuccess: invalidate })
  const block = useMutation({ mutationFn: () => blockApi.block(userId), onSuccess: invalidate })
  const unblock = useMutation({ mutationFn: () => blockApi.unblock(userId), onSuccess: invalidate })
  const chat = useMutation({
    mutationFn: () => openDirectChat(userId),
    onSuccess: (conversationId) => navigate(`/messages/${conversationId}`),
  })
  if (stats.isPending) return <Spinner label="" />
  if (stats.isError) return null
  const r = stats.data.relationship_with_me
  const busy =
    sendReq.isPending || acceptReq.isPending || unfriend.isPending || follow.isPending ||
    unfollow.isPending || block.isPending || unblock.isPending || chat.isPending || declineReq.isPending

  return (
    <div className="mt-3 space-y-2">
      <div className="flex flex-wrap gap-2">
        {r.friend ? (
          <button className="btn-ghost" disabled={busy} onClick={() => unfriend.mutate()}>Huỷ kết bạn</button>
        ) : r.friend_request_status === 'PENDING' ? (
          <button className="btn-ghost" disabled={busy} onClick={() => declineReq.mutate()}>Huỷ lời mời</button>
        ) : r.friend_request_status === 'NONE' || r.friend_request_status === 'DECLINED' ? (
          <button className="btn-primary" disabled={busy} onClick={() => sendReq.mutate()}>+ Kết bạn</button>
        ) : (
          <button className="btn-primary" disabled={busy} onClick={() => acceptReq.mutate()}>Chấp nhận kết bạn</button>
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
          <button className="btn-ghost text-danger" disabled={busy} onClick={() => block.mutate()}>Chặn</button>
        )}
        <button className="btn-ghost" onClick={() => setReportOpen(true)}>Báo cáo</button>
      </div>
      {chat.isError && <p className="error-text">{(chat.error as Error).message}</p>}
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
            <Avatar src={u.avatar_url} name={u.full_name} size={36} />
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
        s.setAuth({ ...s.user, avatar_url: updated.avatar_url ?? s.user.avatar_url }, s.accessToken, s.refreshToken)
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

  const avatarPreview = avatarFile ? URL.createObjectURL(avatarFile) : profile.avatar_url
  const coverPreview = coverFile ? URL.createObjectURL(coverFile) : profile.cover_url

  return (
    <Modal open={open} onClose={onClose} title="Chỉnh sửa hồ sơ">
      <div className="space-y-4">
        <div
          className="h-24 rounded-md bg-primary/20 bg-cover bg-center relative"
          style={coverPreview ? { backgroundImage: `url(${coverPreview})` } : {}}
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
        <input ref={avatarRef} type="file" accept="image/*" hidden onChange={(e) => setAvatarFile(e.target.files?.[0] ?? null)} />
        <input ref={coverRef} type="file" accept="image/*" hidden onChange={(e) => setCoverFile(e.target.files?.[0] ?? null)} />
        <div>
          <label className="label">Họ tên *</label>
          <input className="input" value={fullName} onChange={(e) => setFullName(e.target.value)} />
        </div>
        <div>
          <label className="label">Giới thiệu</label>
          <textarea className="input" rows={3} value={bio} onChange={(e) => setBio(e.target.value)} placeholder="Vài dòng về bạn..." />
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

// Danh sách câu hỏi đã đề xuất của user (GET /users/{id}/questions)
function ProfileQuestions({ userId }: { userId: number }) {
  const q = useInfiniteQuery({
    queryKey: ['user-questions', userId],
    queryFn: ({ pageParam }) => userApi.questions(userId, pageParam as string | null, 10),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => (last.pagination.has_next ? last.pagination.after : undefined),
  })
  const sentinel = useInfiniteScroll(q)
  const items = q.data?.pages.flatMap((pg) => pg.items) ?? []

  if (q.isPending) return null
  if (q.isError) {
    // GET /users/{id}/questions có trong spec slide #16 nhưng backend live chưa triển khai
    // (trả 1012 resource-not-found) — ẩn section thay vì error box chắn UI. Khi backend
    // implement endpoint này, section tự hoạt động lại mà không cần sửa code.
    if (q.error instanceof ApiError && q.error.code === '1012') return null
    return <ErrorBox error={q.error} onRetry={() => q.refetch()} />
  }
  if (items.length === 0) return null

  return (
    <>
      <h2 className="font-semibold">Câu hỏi đã đề xuất</h2>
      <div className="card !p-0 divide-y divide-border">
        {items.map((qq) => (
          <div key={qq.question_id} className="px-4 py-3 space-y-1">
            <div className="flex items-center gap-2 text-xs text-textMuted">
              <span className="font-mono">{qq.question_code}</span>
              {qq.source && (
                <Badge tone={qq.source === 'LLM' ? 'primary' : 'muted'}>
                  {qq.source === 'LLM' ? 'AI' : 'Người viết'}
                </Badge>
              )}
            </div>
            <p className="text-sm line-clamp-2">{qq.content}</p>
          </div>
        ))}
      </div>
      <div ref={sentinel} className="py-1 flex justify-center">
        {q.isFetchingNextPage && <Spinner label="" />}
      </div>
    </>
  )
}

// Danh sách phiên đề xuất của user trên profile (RESOLVED → luyện tập; của mình → chi tiết phiên)
function ProfileSessions({ userId, isMe }: { userId: number; isMe: boolean }) {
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
        const to = resolved ? `/sessions/${s.session_id}/practice` : isMe ? `/questions/my-submissions/${s.session_id}` : undefined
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
        return to ? (
          <Link key={s.session_id} to={to} className="card block hover:bg-hoverBg/50 space-y-1">
            {inner}
          </Link>
        ) : (
          <div key={s.session_id} className="card space-y-1">{inner}</div>
        )
      })}
      <div ref={sentinel} className="py-1 flex justify-center">
        {q.isFetchingNextPage && <Spinner label="" />}
      </div>
    </>
  )
}

export default function ProfilePage() {
  const { userId } = useParams()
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
          style={p.cover_url ? { backgroundImage: `url(${p.cover_url})` } : {}}
        />
        <div className="px-4 sm:px-8">
          <div className="flex flex-col sm:flex-row sm:items-end gap-3 sm:gap-4 -mt-12 sm:-mt-9 pb-4 border-b border-border">
            <div className="rounded-full ring-4 ring-surface w-fit">
              <Avatar src={p.avatar_url} name={p.full_name} size={168} />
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
                {{ STUDENT: 'Sinh viên', LECTURER: 'Giảng viên', ADMIN: 'Quản trị viên' }[p.role as string] ?? p.role} · {p.student_lecturer_code}
                {p.school_faculty ? ` · ${p.school_faculty}` : ''}
              </p>
            </div>
            <div className="shrink-0 sm:pb-1">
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
                        <Award size={42} className="mx-auto text-warning" />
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
            <ProfileSessions userId={p.user_id} isMe={isMe} />
            <ProfileQuestions userId={p.user_id} />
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
                      <Award size={22} className="text-warning" />
                    )}
                    <div>
                      <div className="text-xs font-semibold">{b.name}</div>
                      <div className="text-[10px] uppercase text-textMuted">{b.badge_tier}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
          <ProfileSessions userId={p.user_id} isMe={isMe} />
          <ProfileQuestions userId={p.user_id} />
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
        </div>
      )}

      </div>

      {isMe && <EditProfileModal profile={p} open={editOpen} onClose={() => setEditOpen(false)} />}
      {isMe && followTab && <FollowListModal tab={followTab} onClose={() => setFollowTab(null)} />}
    </div>
  )
}
