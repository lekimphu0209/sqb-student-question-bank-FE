import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Ban, Rss, Send, UserCheck, UserPlus, Users, type LucideIcon } from 'lucide-react'
import { blockApi, followApi, friendApi } from '@/api/endpoints'
import type { Author, CursorPage, FriendItem } from '@/api/types'
import { useInfiniteScroll } from '@/lib/infiniteScroll'
import { CardSkeleton, ConfirmModal, EmptyState, ErrorBox, Modal, timeAgo , resolveMediaUrl } from '@/components/ui'
import { toast } from '@/lib/toast'

type Tab = 'friends' | 'received' | 'sent' | 'following'

const TABS: { key: Tab; label: string; Icon: LucideIcon }[] = [
  { key: 'friends', label: 'Tất cả bạn bè', Icon: Users },
  { key: 'received', label: 'Lời mời kết bạn', Icon: UserPlus },
  { key: 'sent', label: 'Đã gửi lời mời', Icon: Send },
  { key: 'following', label: 'Đang theo dõi', Icon: Rss },
]

// Card vuông kiểu FB: avatar vuông + tên + số bạn chung + nút hành động
function PersonCard({
  user,
  sub,
  children,
}: {
  user: Pick<Author, 'user_id' | 'full_name' | 'avatar_url'>
  sub?: string
  children?: React.ReactNode
}) {
  return (
    <div className="card !p-0 overflow-hidden">
      <Link to={`/users/${user.user_id}`} className="block">
        {user.avatar_url ? (
          <img src={resolveMediaUrl(user.avatar_url) ?? ''} alt={user.full_name} className="w-full aspect-square object-cover bg-bg" />
        ) : (
          <div className="w-full aspect-square bg-primary/10 text-primary flex items-center justify-center text-5xl font-bold">
            {user.full_name?.[0]?.toUpperCase() ?? '?'}
          </div>
        )}
      </Link>
      <div className="p-3 space-y-2">
        <div className="leading-tight">
          <Link to={`/users/${user.user_id}`} className="font-semibold hover:underline truncate block">
            {user.full_name}
          </Link>
          {sub && <div className="text-xs text-textMuted mt-0.5">{sub}</div>}
        </div>
        <div className="flex flex-col gap-1.5">{children}</div>
      </div>
    </div>
  )
}

type Cursor = string | number | null
// Tải theo trang: người có nhiều bạn vẫn xem được hết
function usePeople<T>(key: string[], enabled: boolean, load: (after: Cursor) => Promise<Pick<CursorPage<T>, 'items' | 'pagination'>>) {
  const q = useInfiniteQuery({
    queryKey: key,
    queryFn: ({ pageParam }) => load(pageParam),
    initialPageParam: null as Cursor,
    getNextPageParam: (last) => (last.pagination?.has_next ? last.pagination.after : undefined),
    enabled,
  })
  return { ...q, items: q.data?.pages.flatMap((p) => p.items) ?? [] }
}

export default function FriendsPage() {
  const [tab, setTab] = useState<Tab>('friends')
  const [blockTarget, setBlockTarget] = useState<Author | null>(null)
  const qc = useQueryClient()
  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ['friends'] })
    qc.invalidateQueries({ queryKey: ['friend-req'] })
    qc.invalidateQueries({ queryKey: ['following'] })
    qc.invalidateQueries({ queryKey: ['rel-stats'] })
    qc.invalidateQueries({ queryKey: ['profile'] })
  }

  const friends = usePeople(['friends', 'list'], tab === 'friends', (after) => friendApi.list(after, 50))
  const received = usePeople(['friend-req', 'received'], tab === 'received', (after) => friendApi.received(after, 50))
  const sent = usePeople(['friend-req', 'sent'], tab === 'sent', (after) => friendApi.sent(after, 50))
  const following = usePeople(['following'], tab === 'following', (after) => followApi.following(after, 50))
  const sentinel = useInfiniteScroll({ friends, received, sent, following }[tab])
  const [unfriendTarget, setUnfriendTarget] = useState<FriendItem | null>(null)
  const onError = (e: Error) => {
    toast(e.message, 'error')
    invalidate() // lời mời có thể đã bị rút hoặc xử lý ở nơi khác
  }

  const unfriend = useMutation({ mutationFn: (id: number) => friendApi.unfriend(id), onSuccess: () => { invalidate(); setUnfriendTarget(null); toast('Đã huỷ kết bạn', 'success') } })
  const accept = useMutation({ mutationFn: (id: number) => friendApi.accept(id), onSuccess: invalidate, onError })
  const decline = useMutation({ mutationFn: (id: number) => friendApi.decline(id), onSuccess: invalidate, onError })
  const cancelReq = useMutation({
    mutationFn: (id: number) => friendApi.cancelRequest(id),
    onSuccess: () => {
      invalidate()
      toast('Đã thu hồi lời mời', 'success')
    },
    onError: (e: Error) => toast(e.message, 'error'),
  })
  const unfollow = useMutation({ mutationFn: (id: number) => followApi.unfollow(id), onSuccess: invalidate, onError })
  const block = useMutation({
    mutationFn: (id: number) => blockApi.block(id),
    onSuccess: () => {
      invalidate()
      setBlockTarget(null)
      toast('Đã chặn người dùng', 'success')
    },
    onError: (e: Error) => toast(e.message, 'error'),
  })

  const busy = unfriend.isPending || cancelReq.isPending || accept.isPending || decline.isPending || unfollow.isPending || block.isPending
  const active = TABS.find((t) => t.key === tab)!

  return (
    <div className="lg:flex lg:min-h-[calc(100vh-56px)]">
      {/* Sidebar riêng kiểu FB Friends */}
      <aside className="lg:w-[320px] lg:shrink-0 lg:border-r lg:border-border bg-surface lg:sticky lg:top-14 lg:h-[calc(100vh-56px)]">
        <div className="px-4 pt-4 pb-2">
          <h1 className="text-2xl font-bold">Bạn bè</h1>
        </div>
        <nav className="px-2 pb-3 flex lg:flex-col gap-1 overflow-x-auto [scrollbar-width:none]">
          {TABS.map(({ key, label, Icon }) => (
            <button
              key={key}
              className={`flex items-center gap-3 rounded-lg px-3 py-2 text-[15px] font-semibold whitespace-nowrap transition-colors duration-150 ${
                tab === key ? 'bg-primary/10 text-primary' : 'text-text hover:bg-hoverBg'
              }`}
              onClick={() => setTab(key)}
            >
              <span className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${tab === key ? 'bg-sent text-white' : 'bg-secondaryBtn'}`}>
                <Icon size={17} />
              </span>
              {label}
            </button>
          ))}
        </nav>
      </aside>

      {/* Lưới card vuông */}
      <main className="flex-1 min-w-0 p-4">
        <h2 className="text-lg font-bold mb-3">{active.label}</h2>

        {tab === 'friends' && (
          <>
            {friends.isPending && <CardSkeleton />}
            {friends.isError && <ErrorBox error={friends.error} onRetry={() => friends.refetch()} />}
            {friends.isSuccess && friends.items.length === 0 && (
              <EmptyState icon={<Users size={32} />}>Chưa có bạn bè nào.</EmptyState>
            )}
            <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3">
              {friends.items.map((f: FriendItem) => (
                <PersonCard
                  key={f.user_id}
                  user={f}
                  sub={`${f.mutual_friends_count} bạn chung · kết bạn ${timeAgo(f.friends_since).toLowerCase()}`}
                >
                  <Link className="btn-primary w-full text-center" to={`/messages/new?to=${f.user_id}`}>
                    Nhắn tin
                  </Link>
                  <button className="btn-secondary w-full" disabled={busy} onClick={() => { unfriend.reset(); setUnfriendTarget(f) }}>
                    Huỷ kết bạn
                  </button>
                  <button
                    className="text-xs text-textMuted hover:text-danger hover:underline self-center"
                    disabled={busy}
                    onClick={() => setBlockTarget(f)}
                  >
                    <Ban size={12} className="inline -mt-0.5 mr-1" />Chặn
                  </button>
                </PersonCard>
              ))}
            </div>
          </>
        )}

        {tab === 'received' && (
          <>
            {received.isPending && <CardSkeleton />}
            {received.isError && <ErrorBox error={received.error} onRetry={() => received.refetch()} />}
            {received.isSuccess && received.items.length === 0 && (
              <EmptyState icon={<UserPlus size={32} />}>Không có lời mời nào.</EmptyState>
            )}
            <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3">
              {received.items.map((r) => {
                const u = (r as any).requester ?? r.user
                return (
                  <PersonCard
                    key={u.user_id}
                    user={u}
                    sub={`${r.mutual_friends_count} bạn chung · ${timeAgo(r.created_at)}`}
                  >
                    <button className="btn-primary w-full" disabled={busy} onClick={() => accept.mutate(u.user_id)}>
                      Chấp nhận
                    </button>
                    <button className="btn-secondary w-full" disabled={busy} onClick={() => decline.mutate(u.user_id)}>
                      Từ chối
                    </button>
                    <button
                      className="text-xs text-textMuted hover:text-danger hover:underline self-center"
                      disabled={busy}
                      onClick={() => setBlockTarget(u)}
                    >
                      <Ban size={12} className="inline -mt-0.5 mr-1" />Chặn
                    </button>
                  </PersonCard>
                )
              })}
            </div>
          </>
        )}

        {tab === 'sent' && (
          <>
            {sent.isPending && <CardSkeleton />}
            {sent.isError && <ErrorBox error={sent.error} onRetry={() => sent.refetch()} />}
            {sent.isSuccess && sent.items.length === 0 && (
              <EmptyState icon={<Send size={32} />}>Bạn chưa gửi lời mời nào.</EmptyState>
            )}
            <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3">
              {sent.items.map((r) => {
                const u = (r as any).receiver ?? r.user
                return (
                  <PersonCard
                    key={u.user_id}
                    user={u}
                    sub={`${r.mutual_friends_count} bạn chung · ${timeAgo(r.created_at)}`}
                  >
                    <button className="btn-secondary w-full" disabled={busy} onClick={() => cancelReq.mutate(u.user_id)}>
                      Thu hồi lời mời
                    </button>
                    <button
                      className="text-xs text-textMuted hover:text-danger hover:underline self-center"
                      disabled={busy}
                      onClick={() => setBlockTarget(u)}
                    >
                      Chặn
                    </button>
                  </PersonCard>
                )
              })}
            </div>
          </>
        )}

        {tab === 'following' && (
          <>
            {following.isPending && <CardSkeleton />}
            {following.isError && <ErrorBox error={following.error} onRetry={() => following.refetch()} />}
            {following.isSuccess && following.items.length === 0 && (
              <EmptyState icon={<UserCheck size={32} />}>Bạn chưa theo dõi ai.</EmptyState>
            )}
            <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3">
              {following.items.map((u) => (
                <PersonCard
                  key={u.user_id}
                  user={u}
                  sub={u.friend ? 'Bạn bè' : 'Đang theo dõi'}
                >
                  <Link className="btn-secondary w-full text-center" to={`/users/${u.user_id}`}>
                    Xem trang cá nhân
                  </Link>
                  <button className="btn-secondary w-full" disabled={busy} onClick={() => unfollow.mutate(u.user_id)}>
                    Bỏ theo dõi
                  </button>
                </PersonCard>
              ))}
            </div>
          </>
        )}
        <div ref={sentinel} className="h-4" />
      </main>

      {unfriendTarget && (
        <ConfirmModal title="Huỷ kết bạn?" confirmLabel="Huỷ kết bạn" pending={unfriend.isPending} error={unfriend.error} onConfirm={() => unfriend.mutate(unfriendTarget.user_id)} onClose={() => setUnfriendTarget(null)}>
          <p><b>{unfriendTarget.full_name}</b> sẽ không còn trong danh sách bạn bè. Muốn kết bạn lại phải gửi lời mời mới.</p>
        </ConfirmModal>
      )}

      {/* Modal xác nhận chặn */}
      <Modal open={blockTarget !== null} onClose={() => setBlockTarget(null)} title="Chặn người dùng?">
        <p className="text-sm text-textMuted">
          <b>{blockTarget?.full_name}</b> sẽ không nhìn thấy bạn và ngược lại (bài viết, tin nhắn, lời mời đều bị ẩn hai chiều).
        </p>
        {block.isError && <p className="error-text">{(block.error as Error).message}</p>}
        <div className="flex gap-2">
          <button className="btn-ghost flex-1" onClick={() => setBlockTarget(null)}>Huỷ</button>
          <button
            className="btn-primary flex-1 !bg-dangerSolid"
            disabled={block.isPending}
            onClick={() => blockTarget && block.mutate(blockTarget.user_id)}
          >
            {block.isPending ? 'Đang chặn...' : 'Chặn'}
          </button>
        </div>
      </Modal>
    </div>
  )
}
