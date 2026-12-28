import { useState } from 'react'
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { cosmeticApi } from '@/api/endpoints'
import type { CosmeticRarity, InventoryItem, ShopItem } from '@/api/types'
import { useInfiniteScroll } from '@/lib/infiniteScroll'
import { toast } from '@/lib/toast'
import { Avatar, CardSkeleton, EmptyState, ErrorBox, Spinner, Tabs , resolveMediaUrl, PageHeader } from '@/components/ui'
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
  const [buyingId, setBuyingId] = useState<number | null>(null)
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
    onMutate: (id) => setBuyingId(id),
    onSettled: () => setBuyingId(null),
    onSuccess: () => {
      toast('Mua vật phẩm thành công!', 'success')
      invalidate()
    },
    onError: (e: Error) => toast(e.message, 'error'),
  })

  const equip = useMutation({
    mutationFn: ({ id, on }: { id: number; on: boolean }) => (on ? cosmeticApi.equip(id) : cosmeticApi.unequip(id)),
    onMutate: ({ id }) => setEquipId(id),
    onSettled: () => setEquipId(null),
    onSuccess: (_d, v) => {
      toast(v.on ? 'Đã trang bị' : 'Đã tháo gỡ', 'success')
      invalidate()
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
              <ShopCard key={it.cosmetic_id} item={it} points={points} buying={buyingId === it.cosmetic_id} onBuy={() => buy.mutate(it.cosmetic_id)} />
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
                        onToggle={() => equip.mutate({ id: it.cosmetic_id, on: !isEquipped })}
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
          <Avatar src={equipped.AVATAR_FRAME.asset_url} name="" size={44} />
          <span className="font-semibold">{equipped.AVATAR_FRAME.name}</span>
        </div>
      )}
    </>
  )
}
