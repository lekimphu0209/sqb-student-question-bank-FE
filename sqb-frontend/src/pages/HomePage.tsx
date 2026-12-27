import { useEffect, useRef, useState } from 'react'
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { ArrowUp, BookOpenCheck, MessageCircle, Newspaper, ThumbsUp } from 'lucide-react'
import { feedApi, postApi, reactApi } from '@/api/endpoints'
import type { FeedItem, Post } from '@/api/types'
import PostComposer from '@/components/PostComposer'
import PostCard from '@/components/PostCard'
import PostComments from '@/components/PostComments'
import StoryReel from '@/components/StoryReel'
import { Avatar, BadgeIcon, CardSkeleton, EmptyState, ErrorBox, timeAgo } from '@/components/ui'
import { MESSAGES } from '@/i18n/messages'

// Feed chỉ trả activity summary — hydrate full post qua /posts/{id} để render PostCard
// tương tác đầy đủ (like/comment/menu) với reacted_by_me + react_count chính xác từ server.
// Tối ưu N+1: dựng Post tạm từ feed payload làm placeholderData -> card hiển thị NGAY
// (text/author/count có sẵn trong feed), React Query vẫn fetch nền đúng 1 lần/post (dedupe
// theo post_id) rồi thay bằng dữ liệu đầy đủ — không còn skeleton flash xếp chồng.
function seedPostFromFeed(item: FeedItem): Post {
  const c = item.content as Record<string, any>
  const mediaUrl = c.media_url ?? c.media_urls?.[0]?.url
  return {
    post_id: Number(c.post_id ?? item.target_id),
    content: String(c.content ?? c.description ?? c.title ?? ''),
    media_urls: mediaUrl ? [{ key: 'feed-preview', url: String(mediaUrl), type: 'IMAGE' as const }] : [],
    author: item.actor,
    react_count: Number(c.react_count ?? 0),
    comment_count: Number(c.comment_count ?? 0),
    reacted_by_me: !!c.my_reaction || c.reacted_by_me === true,
    my_reaction: c.my_reaction ?? null,
    created_at: item.created_at,
    post_type: c.post_type,
    subject_name: c.subject_name,
    subject_code: c.subject_code,
    session_id: c.session_id != null ? Number(c.session_id) : undefined,
  }
}

function HydratedPostCard({ item }: { item: FeedItem }) {
  const postId = Number((item.content as Record<string, any>).post_id ?? item.target_id)
  // placeholderData luôn coi là stale -> vẫn fetch nền, chỉ thay đổi trải nghiệm chờ
  const q = useQuery({
    queryKey: ['post', postId],
    queryFn: () => postApi.byId(postId),
    placeholderData: seedPostFromFeed(item),
  })
  if (q.isError) return null // post đã xoá / không có quyền xem → bỏ qua khỏi feed
  if (!q.data) return <CardSkeleton />
  return <PostCard post={q.data} showComments />
}

// Card cho feed item loại "phiên câu hỏi được duyệt" — like/bình luận tương tác thật (SESSION được backend hỗ trợ react + comment)
function SessionFeedCard({ item }: { item: FeedItem }) {
  const c = item.content as Record<string, any>
  const sessionId = Number(c.session_id ?? item.target_id)
  // QUAN TRỌNG: feed item này THỰC CHẤT là một POST (target_type=POST, target_id=post_id).
  // Backend đếm react_count/comment_count hiển thị trên feed theo POST target — không phải SESSION.
  // (Verified: like/comment ghi vào SESSION đi vào bucket riêng, count trên feed không bao giờ đổi;
  // comment POST/1506 trả đúng 2 items khớp count trong khi SESSION/1303 trống — bug user report.)
  const postId = Number(item.target_id)
  const resolved = !c.status || c.status === 'RESOLVED' || c.post_type === 'QUESTION_APPROVED_NOTIFICATION'
  // Feed TRẢ reacted_by_me + my_reaction — khởi tạo đúng trạng thái đã like, sync khi feed refetch
  const serverLiked = !!c.my_reaction || c.reacted_by_me === true
  const serverCount = Number(c.react_count ?? 0)
  const [liked, setLiked] = useState(serverLiked)
  const [count, setCount] = useState(serverCount)
  const [commentsOpen, setCommentsOpen] = useState(false)
  const commentInputRef = useRef<HTMLInputElement | null>(null)

  // Đồng bộ lại khi feed refetch (VD sau khi invalidate) — tránh ghi đè optimistic đang pending
  useEffect(() => {
    if (!like.isPending) {
      setLiked(serverLiked)
      setCount(serverCount)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [serverLiked, serverCount])

  const like = useMutation({
    mutationFn: () => reactApi.toggle('POST', postId, 'LIKE'),
    onMutate: () => {
      setLiked((v) => !v)
      setCount((n) => n + (liked ? -1 : 1))
    },
    onError: () => {
      setLiked(serverLiked)
      setCount(serverCount)
    },
    onSuccess: (d) => {
      setLiked(d.my_reaction != null)
      setCount(d.total_count)
    },
  })

  const cmtCount = Number(c.comment_count ?? 0)
  return (
    <div className="card space-y-3">
      {/* Header giống PostCard: avatar + tên tác giả + thời gian */}
      <div className="flex items-center gap-3">
        <Link to={`/users/${item.actor.user_id}`} className="shrink-0">
          <Avatar src={item.actor.avatar_url} name={item.actor.full_name} size={40} />
        </Link>
        <div className="leading-tight flex-1 min-w-0">
          <Link to={`/users/${item.actor.user_id}`} className="font-semibold hover:underline">
            {item.actor.full_name}
          </Link>
          <div className="text-xs text-textMuted mt-0.5 flex items-center gap-1">
            {timeAgo(item.created_at)}
            <span>·</span>
            <BookOpenCheck size={12} className="text-success" />
            <span className="text-success font-medium truncate">
              {c.subject_code ? `${c.subject_code} · ` : ''}{c.subject_name ?? (c.post_type === 'QUESTION_APPROVED_NOTIFICATION' ? 'Câu hỏi được duyệt' : 'Phiên câu hỏi')}
            </span>
          </div>
        </div>
      </div>

      {c.title && <div className="font-semibold text-[15px]">{c.title}</div>}
      {c.description && <p className="text-sm whitespace-pre-wrap break-words">{c.description}</p>}

      {/* Hàng số đếm giống PostCard */}
      {(count > 0 || cmtCount > 0) && (
        <div className="flex items-center text-sm text-textMuted">
          {count > 0 && (
            <span className="inline-flex items-center gap-1.5">
              <span className="w-[18px] h-[18px] rounded-full bg-primary flex items-center justify-center">
                <ThumbsUp size={11} className="text-white fill-current" />
              </span>
              {count}
            </span>
          )}
          {cmtCount > 0 && <span className="ml-auto">{cmtCount} bình luận</span>}
        </div>
      )}

      {/* Action bar full-width giống PostCard */}
      <footer className="border-t border-border pt-1">
        <div className={`grid ${resolved ? 'grid-cols-3' : 'grid-cols-2'} gap-1`}>
          <button
            className={`flex items-center justify-center gap-1.5 h-8 rounded-md text-[15px] font-semibold transition-colors duration-150 hover:bg-hoverBg ${liked ? 'text-like' : 'text-textMuted'}`}
            onClick={() => like.mutate()}
            disabled={like.isPending}
          >
            <ThumbsUp size={18} className={liked ? 'fill-current' : ''} />
            Thích
          </button>
          <button
            className={`flex items-center justify-center gap-1.5 h-8 rounded-md text-[15px] font-semibold transition-colors duration-150 hover:bg-hoverBg ${commentsOpen ? 'text-primary' : 'text-textMuted'}`}
            onClick={() => {
              const next = !commentsOpen
              setCommentsOpen(next)
              // Mở xong focus thẳng ô nhập — giống hành vi PostCard/FB
              if (next) setTimeout(() => commentInputRef.current?.focus(), 50)
            }}
          >
            <MessageCircle size={18} />
            Bình luận
          </button>
          {resolved && (
            <Link
              to={`/sessions/${sessionId}/practice`}
              className="flex items-center justify-center gap-1.5 h-8 rounded-md text-[15px] font-semibold text-success transition-colors duration-150 hover:bg-hoverBg"
            >
              <BookOpenCheck size={18} />
              Luyện tập
            </Link>
          )}
        </div>
      </footer>

      {commentsOpen && (
        <div className="border-t border-border pt-3">
          <PostComments postId={postId} preview externalInputRef={commentInputRef} />
        </div>
      )}
    </div>
  )
}

// Card cho feed item mốc thành tích (EARNED_BADGE ...) — đóng khung thay vì lộ action_type
function ActivityFeedCard({ item }: { item: FeedItem }) {
  const c = item.content as Record<string, any>
  const label: Record<string, string> = {
    EARNED_BADGE: 'đã đạt huy hiệu mới',
    LEVEL_UP: 'đã lên cấp',
    STREAK: 'đang có chuỗi điểm danh',
  }
  return (
    <div className="card space-y-3">
      <div className="flex items-center gap-3">
        <Link to={`/users/${item.actor.user_id}`} className="shrink-0">
          <Avatar src={item.actor.avatar_url} name={item.actor.full_name} size={40} />
        </Link>
        <div className="leading-tight">
          <Link to={`/users/${item.actor.user_id}`} className="font-semibold hover:underline">
            {item.actor.full_name}
          </Link>
          <div className="text-xs text-textMuted mt-0.5">
            {label[item.action_type] ?? item.action_type.toLowerCase().replace(/_/g, ' ')} · {timeAgo(item.created_at)}
          </div>
        </div>
      </div>
      {c.media_url && (
        <div className="rounded-xl bg-gradient-to-br from-primary/10 via-primary/5 to-transparent py-8 flex items-center justify-center">
          <BadgeIcon src={c.media_url} name={c.badge_name ?? c.title ?? 'Badge'} size={96} />
        </div>
      )}
      {c.title && <div className="font-semibold text-[15px]">{c.title}</div>}
      {c.description && <p className="text-sm text-textMuted">{c.description}</p>}
      {Number(c.react_count ?? 0) > 0 && (
        <div className="border-t border-border pt-2 text-sm text-textMuted inline-flex items-center gap-1.5">
          <span className="w-[18px] h-[18px] rounded-full bg-primary flex items-center justify-center">
            <ThumbsUp size={11} className="text-white fill-current" />
          </span>
          {c.react_count}
        </div>
      )}
    </div>
  )
}

const FEED_CACHE_KEY = 'sqb-feed-cache'

function loadFeedCache(): FeedItem[] {
  try {
    const raw = localStorage.getItem(FEED_CACHE_KEY)
    return raw ? (JSON.parse(raw) as FeedItem[]) : []
  } catch {
    return []
  }
}

export default function HomePage() {
  const qc = useQueryClient()
  const [since, setSince] = useState<number>(Date.now())
  const [cached] = useState<FeedItem[]>(loadFeedCache)
  const sentinelRef = useRef<HTMLDivElement>(null)

  const q = useInfiniteQuery({
    queryKey: ['feed'],
    queryFn: ({ pageParam }) => feedApi.list(pageParam, 10),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => (last.pagination.has_next ? last.pagination.after : undefined),
  })

  // Poll số bài mới mỗi 30s -> nút "N bài viết mới"
  const newCount = useQuery({
    queryKey: ['feed-new-count', since],
    queryFn: () => feedApi.newCount(since),
    refetchInterval: 30_000,
    enabled: q.isSuccess,
  })

  // Infinite scroll bằng IntersectionObserver
  useEffect(() => {
    const el = sentinelRef.current
    if (!el) return
    const ob = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting && q.hasNextPage && !q.isFetchingNextPage) q.fetchNextPage()
      },
      { rootMargin: '300px' },
    )
    ob.observe(el)
    return () => ob.disconnect()
  }, [q.hasNextPage, q.isFetchingNextPage, q.fetchNextPage])

  const items = q.data?.pages.flatMap((p) => p.items) ?? []

  // NFR: cache 15 item đầu vào localStorage -> lần sau mở app thấy feed ngay, vẫn refetch nền
  useEffect(() => {
    if (q.isSuccess && q.data?.pages[0]?.items.length) {
      try {
        localStorage.setItem(FEED_CACHE_KEY, JSON.stringify(q.data.pages[0].items.slice(0, 15)))
      } catch {
        // quota đầy -> bỏ qua
      }
    }
  }, [q.isSuccess, q.data])

  // Đang load mà có cache -> hiển thị cache trước
  const showCache = q.isPending && cached.length > 0
  const displayItems = showCache ? cached : items

  function onShowNewPosts() {
    setSince(Date.now())
    qc.invalidateQueries({ queryKey: ['feed'] })
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const fresh = newCount.data?.new_count ?? 0

  return (
    <>
      {fresh > 0 && (
        <div className="sticky top-[60px] z-10 flex justify-center">
          <button
            className="btn-primary !rounded-full !px-5 !py-1.5 shadow-lg"
            onClick={onShowNewPosts}
          >
            <ArrowUp size={15} className="inline -mt-0.5 mr-1" /> {fresh} bài viết mới
          </button>
        </div>
      )}

      <StoryReel />

      <PostComposer />

      {q.isPending && cached.length === 0 && (
        <>
          <CardSkeleton />
          <CardSkeleton />
          <CardSkeleton />
        </>
      )}
      {showCache && <p className="text-xs text-textMuted text-center">Đang cập nhật bảng tin...</p>}
      {q.isError && <ErrorBox error={q.error} onRetry={() => q.refetch()} />}

      {q.isSuccess && items.length === 0 && (
        <EmptyState icon={<Newspaper size={32} />}>Bảng tin trống. Hãy kết bạn hoặc đăng bài đầu tiên!</EmptyState>
      )}

      {displayItems.map((item, i) => {
        const c = item.content as Record<string, any>
        // Phiên câu hỏi (được duyệt / thông báo) → card riêng có link luyện tập
        if (item.target_type === 'POST' && (c.session_id || String(c.post_type ?? '').includes('SESSION')))
          return <SessionFeedCard key={`${item.target_type}-${item.target_id}-${i}`} item={item} />
        // Mọi bài viết thường → hydrate thành PostCard tương tác đầy đủ (like/comment/menu hoạt động)
        if (item.target_type === 'POST')
          return <HydratedPostCard key={`${item.target_type}-${item.target_id}-${i}`} item={item} />
        return (
          <ActivityFeedCard key={`${item.target_type}-${item.target_id}-${i}`} item={item} />
        )
      })}

      <div ref={sentinelRef} />
      {q.isFetchingNextPage && <CardSkeleton />}
      {q.isSuccess && !q.hasNextPage && items.length > 0 && (
        <p className="text-center text-xs text-textMuted">{MESSAGES.noMoreData}</p>
      )}
    </>
  )
}

