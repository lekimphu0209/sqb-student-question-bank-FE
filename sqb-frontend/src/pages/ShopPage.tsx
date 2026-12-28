import { useRef, useState } from 'react'
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { cosmeticApi } from '@/api/endpoints'
import type { CosmeticRarity, InventoryItem, Profile, ShopItem } from '@/api/types'
import { useInfiniteScroll } from '@/lib/infiniteScroll'
import { toast } from '@/lib/toast'
import { useAuthStore } from '@/store/auth'
import { Avatar, CardSkeleton, ConfirmModal, EmptyState, ErrorBox, Spinner, Tabs , resolveMediaUrl, PageHeader } from '@/components/ui'
import { Gem } from 'lucide-react'

const RARITY: Record<CosmeticRarity, { label: string; cls: string }> = {
  COMMON: { label: 'Thường', cls: 'text-textMuted border-border' },
  RARE: { label: 'Hiếm', cls: 'text-primary border-primary/40' },
  EPIC: { label: 'Sử thi', cls: 'text-purple-700 dark:text-purple-300 border-purple-500/40' },
  LEGENDARY: { label: 'Huyền thoại', cls: 'text-warningText border-warning/40' },
}

const SORTS = [
  { key: 'NEWEST', label: 'Mới nhất' },
  { key: 'PRICE_ASC', label: 'Giá thấp → cao' },
  { key: 'PRICE_DESC', label: 'Giá cao → thấp' },
  { key: 'RARITY', label: 'Độ hiếm' },
]

const TYPE_TABS = [
  { key: '', label: 'Tất cả' },
  { key: 'AVATAR_FRAME', label: 'Khung avatar' },
  { key: 'CHAT_BUBBLE', label: 'Bong bóng chat' },
]

function ItemArt({ url, name, size = 64 }: { url: string; name: string; size?: number }) {
  return url ? (
    <img src={resolveMediaUrl(url) ?? ''} alt={name} style={{ width: size, height: size }} className="object-contain" />
  ) : (
    <Gem size={size * 0.6} className="text-textMuted" />
  )
}

function ShopCard({ item, points, buying, onBuy }: { item: ShopItem; points: number; buying: boolean; onBuy: () => void }) {
  const r = RARITY[item.rarity] ?? RARITY.COMMON
  const afford = points >= item.price
  return (
    <div className={`card space-y-2 border ${r.cls} `}>
      <div className="flex items-center justify-center bg-bg rounded-lg py-4">
        <ItemArt url={item.asset_url} name={item.name} />
      </div>
      <div className="font-semibold text-sm">{item.name}</div>
      <div className="text-xs text-textMuted line-clamp-2 min-h-[2rem]">{item.description}</div>
      <div className={`text-xs ${r.cls.split(' ').filter((c) => !c.includes('border')).join(' ')}`}>{r.label}</div>
      <div className="flex items-center justify-between pt-1">
        <span className="text-sm font-bold tabular-nums">
          {item.price} xu
          {item.original_price && item.original_price > item.price && (
            <s className="ml-1.5 text-xs text-textMuted font-normal">{item.original_price}</s>
          )}
        </span>
        {item.owned ? (
          <span className="text-xs font-medium text-success">Đã sở hữu</span>
        ) : (
          <button className="btn-primary !py-1 !px-3 text-xs" disabled={buying || !afford} onClick={onBuy}>
            {buying ? 'Đang mua...' : afford ? 'Mua' : 'Thiếu xu'}
          </button>
        )}
      </div>
    </div>
  )
}

function InventoryCard({
  item,
  equipped,
  busy,
  onToggle,
}: {
  item: InventoryItem
  equipped: boolean
  busy: boolean
  onToggle: () => void
}) {
  const r = RARITY[item.rarity] ?? RARITY.COMMON
  return (
    <div className={`card space-y-2 border ${equipped ? 'border-success' : r.cls} `}>
      <div className="flex items-center justify-center bg-bg rounded-lg py-4 relative">
        <ItemArt url={item.asset_url} name={item.name} />
        {equipped && (
          <span className="absolute top-1.5 right-1.5 text-[10px] bg-successSolid text-white rounded-full px-2 py-0.5 font-semibold">
            Đang dùng
          </span>
        )}
      </div>
      <div className="font-semibold text-sm">{item.name}</div>
      <div className={`text-xs ${r.cls.split(' ').filter((c) => !c.includes('border')).join(' ')}`}>{r.label} · {item.type === 'AVATAR_FRAME' ? 'Khung avatar' : 'Bong bóng chat'}</div>
      <button className={`w-full ${equipped ? 'btn-ghost' : 'btn-primary'} !py-1.5 text-xs`} disabled={busy} onClick={onToggle}>
        {equipped ? 'Tháo gỡ' : 'Trang bị'}
      </button>
    </div>
  )
}

export default function ShopPage() {
  const qc = useQueryClient()
  const [tab, setTab] = useState<'SHOP' | 'BAG'>('SHOP')
  const [type, setType] = useState('')
  const [sortBy, setSortBy] = useState('NEWEST')
  const [picked, setPicked] = useState<ShopItem | null>(null)
  const buyLock = useRef(false) // bấm đúp nhanh hơn một lần vẽ lại thì isPending chưa kịp khoá nút
  const me = useAuthStore((s) => s.user)
  const [equipId, setEquipId] = useState<number | null>(null)

  const shop = useInfiniteQuery({
    queryKey: ['shop', type, sortBy],
    queryFn: ({ pageParam }) =>
      cosmeticApi.shop({ type: type || undefined, sort_by: sortBy, after: pageParam as number | null, limit: 12 }),
    initialPageParam: null as number | null,
    getNextPageParam: (last) =>
      last.pagination?.has_next && last.pagination.after != null ? Number(last.pagination.after) : undefined,
  })
  const sentinel = useInfiniteScroll(shop)

  const bag = useQuery({
    queryKey: ['inventory'],
    queryFn: () => cosmeticApi.inventory(null, 50),
    enabled: tab === 'BAG',
  })

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ['shop'] })
    qc.invalidateQueries({ queryKey: ['inventory'] })
    qc.invalidateQueries({ queryKey: ['profile'] })
    qc.invalidateQueries({ queryKey: ['badges'] })
  }

  const buy = useMutation({
    mutationFn: (id: number) => cosmeticApi.buy(id),
    onSuccess: () => {
      setPicked(null)
      toast('Đã mua. Mở Túi đồ của tôi để trang bị.', 'success')
      invalidate()
    },
    onSettled: () => {
      buyLock.current = false
    },
    // Giá, số xu hoặc hạn bán có thể vừa đổi: tải lại cửa hàng, lỗi hiện trong hộp thoại
    onError: () => qc.invalidateQueries({ queryKey: ['shop'] }),
  })

  const equip = useMutation({
    mutationFn: ({ item, on }: { item: InventoryItem; on: boolean }) => (on ? cosmeticApi.equip(item.cosmetic_id) : cosmeticApi.unequip(item.cosmetic_id)),
    onMutate: ({ item }) => setEquipId(item.cosmetic_id),
    onSettled: () => setEquipId(null),
    onSuccess: (_d, v) => {
      toast(v.on ? 'Đã trang bị' : 'Đã tháo gỡ', 'success')
      const user = useAuthStore.getState().user
      if (user && v.item.type === 'AVATAR_FRAME') {
        const frame_url = v.on ? v.item.asset_url : ''
        useAuthStore.setState({ user: { ...user, frame_url } })
        qc.setQueryData<Profile>(['profile', 'me'], (p) => p && { ...p, frame_url })
      }
      // Khung nằm trong bài viết, bình luận, bảng xếp hạng...: đánh dấu cũ tất cả để lần mở sau lấy khung mới
      qc.invalidateQueries()
    },
    onError: (e: Error) => toast(e.message, 'error'),
  })

  const items = shop.data?.pages.flatMap((p) => p.items) ?? []
  const points = shop.data?.pages[0]?.user_points ?? 0
  const equipped = bag.data?.currently_equipped ?? {}

  return (
    <>
      <PageHeader title="Cửa hàng" desc="Đổi xu lấy khung ảnh đại diện và bong bóng chat.">
        <span className="rounded-lg border border-border bg-surface px-3 py-2 text-sm">
          Số dư <b className="tabular-nums">{points} xu</b>
        </span>
      </PageHeader>

      <Tabs
        tabs={[
          { key: 'SHOP', label: 'Cửa hàng' },
          { key: 'BAG', label: 'Túi đồ của tôi' },
        ]}
        active={tab}
        onChange={(t) => setTab(t as 'SHOP' | 'BAG')}
      />

      {tab === 'SHOP' && (
        <>
          <div className="flex flex-wrap gap-2 items-center">
            {TYPE_TABS.map((t) => (
              <button
                key={t.key}
                aria-pressed={type === t.key}
                className={`rounded-lg px-3 py-1.5 text-sm font-semibold transition-colors ${type === t.key ? 'bg-primary/10 text-primary' : 'text-textMuted hover:bg-hoverBg'}`}
                onClick={() => setType(t.key)}
              >
                {t.label}
              </button>
            ))}
            <select aria-label="Sắp xếp" className="input !w-auto !py-1.5 ml-auto" value={sortBy} onChange={(e) => setSortBy(e.target.value)}>
              {SORTS.map((s) => (
                <option key={s.key} value={s.key}>{s.label}</option>
              ))}
            </select>
          </div>

          {shop.isPending && <CardSkeleton />}
          {shop.isError && <ErrorBox error={shop.error} onRetry={() => shop.refetch()} />}
          {shop.isSuccess && items.length === 0 && (
            <EmptyState icon={<Gem size={26} />}>Cửa hàng chưa có vật phẩm nào.</EmptyState>
          )}
          <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
            {items.map((it) => (
              <ShopCard key={it.cosmetic_id} item={it} points={points} buying={buy.isPending && picked?.cosmetic_id === it.cosmetic_id} onBuy={() => { buy.reset(); setPicked(it) }} />
            ))}
          </div>
          <div ref={sentinel} className="py-2 flex justify-center">
            {shop.isFetchingNextPage && <Spinner label="" />}
          </div>
        </>
      )}

      {tab === 'BAG' && (
        <>
          {bag.isPending && <Spinner />}
          {bag.isError && <ErrorBox error={bag.error} onRetry={() => bag.refetch()} />}
          {bag.data && (
            <>
              <div className="card text-sm flex items-center gap-4">
                <span>
                  Sở hữu <b>{bag.data.summary.total_unlocked}</b> vật phẩm · Bộ sưu tập{' '}
                  <b>{bag.data.summary.collection_completion_percent}%</b>
                </span>
              </div>
              {bag.data.inventory.length === 0 ? (
                <EmptyState>Túi đồ trống. Mua vật phẩm trong cửa hàng nhé!</EmptyState>
              ) : (
                <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                  {bag.data.inventory.map((it) => {
                    const isEquipped = Object.values(equipped).some((e) => e.cosmetic_id === it.cosmetic_id)
                    return (
                      <InventoryCard
                        key={it.cosmetic_id}
                        item={it}
                        equipped={isEquipped}
                        busy={equipId === it.cosmetic_id}
                        onToggle={() => equip.mutate({ item: it, on: !isEquipped })}
                      />
                    )
                  })}
                </div>
              )}
            </>
          )}
        </>
      )}

      {/* Preview khung avatar đang trang bị */}
      {tab === 'BAG' && equipped.AVATAR_FRAME && (
        <div className="card flex items-center gap-3 text-sm">
          <span className="text-textMuted">Khung đang dùng:</span>
          <span className="p-1.5"><Avatar src={me?.avatar_url} frame={equipped.AVATAR_FRAME.asset_url} name={me?.username} size={44} /></span>
          <span className="font-semibold">{equipped.AVATAR_FRAME.name}</span>
        </div>
      )}

      {picked && (
        <ConfirmModal
          title="Mua vật phẩm?"
          confirmLabel={`Mua với ${picked.price} xu`}
          danger={false}
          pending={buy.isPending}
          error={buy.error}
          onConfirm={() => {
            if (buyLock.current) return
            buyLock.current = true
            buy.mutate(picked.cosmetic_id)
          }}
          onClose={() => setPicked(null)}
        >
          <div className="flex items-center gap-4">
            <span className="p-3 shrink-0">
              {picked.type === 'AVATAR_FRAME'
                ? <Avatar src={me?.avatar_url} frame={picked.asset_url} name={me?.username} size={64} />
                : <ItemArt url={picked.asset_url} name={picked.name} />}
            </span>
            <div className="space-y-1 min-w-0">
              <p className="font-semibold">{picked.name}</p>
              <p>Số dư {points} xu, còn lại <b>{points - picked.price} xu</b> sau khi mua.</p>
            </div>
          </div>
        </ConfirmModal>
      )}
    </>
  )
}
