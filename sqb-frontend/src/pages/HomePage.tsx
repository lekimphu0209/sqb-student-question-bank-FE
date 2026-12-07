import { useEffect, useRef, useState } from 'react'
import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { ArrowUp, BookOpenCheck, MessageCircle, Newspaper, ThumbsUp } from 'lucide-react'
import { feedApi } from '@/api/endpoints'
import type { FeedItem, Post } from '@/api/types'
import PostComposer from '@/components/PostComposer'
import PostCard from '@/components/PostCard'
import StoryReel from '@/components/StoryReel'
import { Avatar, BadgeIcon, CardSkeleton, EmptyState, ErrorBox, timeAgo } from '@/components/ui'
import { MESSAGES } from '@/i18n/messages'

function feedItemToPost(item: FeedItem): Post | null {
  if (item.target_type !== 'POST') return null
  const c = item.content as Record<string, any>
  // Feed content có thể là session summary (không có post content) hoặc post summary
  // Chỉ tạo Post khi có content/text/media thực sự
  const hasContent = c.text || c.content || c.description || (Array.isArray(c.media_urls) && c.media_urls.length > 0) || c.media_url
  if (!hasContent) return null
  
  // Backend trả media_urls dạng MediaItem[] {key,url,type,...} → extract url cho PostCard
  const rawMedia: unknown = c.media_urls
  const media_urls = Array.isArray(rawMedia)
    ? (rawMedia as { url?: string; type?: string }[])
        .filter((m) => m && typeof m === 'object' && typeof m.url === 'string')
        .map((m) => ({ key: '', url: m.url!, type: (m.type as 'IMAGE' | 'VIDEO' | 'DOCUMENT') ?? 'IMAGE' }))
    : typeof rawMedia === 'string' && rawMedia.length > 0
      ? [{ key: '', url: rawMedia, type: 'IMAGE' as const }]
      : c.media_url
        ? [{ key: '', url: c.media_url, type: 'VIDEO' as const }]
        : []
  return {
    post_id: Number(c.post_id ?? item.target_id),
    content: String(c.text ?? c.content ?? c.description ?? c.title ?? ''),
    media_urls,
    author: item.actor,
    react_count: Number(c.like_count ?? c.react_count ?? 0),
    comment_count: Number(c.comment_count ?? 0),
    reacted_by_me: Boolean(c.reacted_by_me ?? c.my_reaction === 'LIKE'),
    created_at: item.created_at,
  }
}

// Card cho feed item loại "phiên câu hỏi được duyệt" → link tới trang luyện tập
function SessionFeedCard({ item }: { item: FeedItem }) {
  const c = item.content as Record<string, any>
  const sessionId = Number(c.session_id ?? item.target_id)
  const resolved = !c.status || c.status === 'RESOLVED' || c.post_type === 'QUESTION_APPROVED_NOTIFICATION'
  return (
    <div className="card space-y-2">
      <div className="flex items-center gap-2 text-xs text-textMuted">
        <BookOpenCheck size={14} className="text-success" />
        <span className="font-medium text-success">{c.subject_code ? `${c.subject_code} · ` : ''}{c.subject_name}</span>
        <span className="ml-auto">{c.post_type === 'QUESTION_APPROVED_NOTIFICATION' ? 'Câu hỏi được duyệt' : 'Phiên câu hỏi'}</span>
      </div>
      {c.title && <div className="font-semibold text-sm">{c.title}</div>}
      {c.description && <p className="text-sm text-textMuted line-clamp-2">{c.description}</p>}
      <div className="flex items-center gap-3 text-xs text-textMuted border-t border-border pt-2">
        <span className="inline-flex items-center gap-1"><ThumbsUp size={12} /> {Number(c.react_count ?? 0)}</span>
        <span className="inline-flex items-center gap-1"><MessageCircle size={12} /> {Number(c.comment_count ?? 0)}</span>
        {resolved && (
          <Link to={`/sessions/${sessionId}/practice`} className="btn-primary !py-1 !px-3 text-xs ml-auto">
            Luyện tập
          </Link>
        )}
      </div>
    </div>
  )
}

// Card cho CREATED_POST items - feed chỉ có summary, không có full content/media
function PostSummaryCard({ item }: { item: FeedItem }) {
  const c = item.content as Record<string, any>
  const postId = Number(c.post_id ?? item.target_id)
  return (
    <div className="card space-y-2">
      <div className="flex items-center gap-3">
        <Link to={`/users/${item.actor.user_id}`} className="shrink-0">
          <Avatar src={item.actor.avatar_url} name={item.actor.full_name} size={40} />
        </Link>
        <div className="leading-tight flex-1">
          <Link to={`/users/${item.actor.user_id}`} className="font-semibold hover:underline">
            {item.actor.full_name}
          </Link>
          <div className="text-xs text-textMuted mt-0.5">{timeAgo(item.created_at)}</div>
        </div>
      </div>
      {c.title && <div className="font-semibold text-sm">{c.title}</div>}
      {c.description && <p className="text-sm text-textMuted line-clamp-2">{c.description}</p>}
      <div className="flex items-center gap-3 text-xs text-textMuted border-t border-border pt-2">
        <span className="inline-flex items-center gap-1"><ThumbsUp size={12} /> {Number(c.react_count ?? 0)}</span>
        <span className="inline-flex items-center gap-1"><MessageCircle size={12} /> {Number(c.comment_count ?? 0)}</span>
        <Link to={`/posts/${postId}`} className="btn-ghost !py-1 !px-3 text-xs ml-auto">
          Xem bài viết
        </Link>
      </div>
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
        // CREATED_POST items chỉ có summary trong feed, không có full content/media
        if (item.target_type === 'POST' && item.action_type === 'CREATED_POST')
          return <PostSummaryCard key={`${item.target_type}-${item.target_id}-${i}`} item={item} />
        const post = feedItemToPost(item)
        if (post) return <PostCard key={`${item.target_type}-${item.target_id}-${i}`} post={post} />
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

