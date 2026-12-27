import { useEffect, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { EyeOff, Lock, Mail, MessageSquareText, Search, Users } from 'lucide-react'
import { convApi, friendApi } from '@/api/endpoints'
import type { Conversation } from '@/api/types'
import { useConversations } from '@/lib/conversations'
import { useInfiniteScroll } from '@/lib/infiniteScroll'
import { Avatar, CardSkeleton, EmptyState, ErrorBox, Modal, Spinner, timeAgo } from '@/components/ui'
import ChatThread from '@/components/ChatThread'
import { toast } from '@/lib/toast'

// Modal tạo nhóm chat: tên nhóm + chọn thành viên từ danh sách bạn bè
function CreateGroupModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const navigate = useNavigate()
  const qc = useQueryClient()
  const [name, setName] = useState('')
  const [picked, setPicked] = useState<number[]>([])
  const [err, setErr] = useState<string | null>(null)

  const friends = useQuery({
    queryKey: ['friends-for-group'],
    queryFn: () => friendApi.list(null, 50),
    enabled: open,
  })

  const create = useMutation({
    mutationFn: () => convApi.createGroup(name.trim(), picked),
    onSuccess: (c) => {
      qc.invalidateQueries({ queryKey: ['conversations'] })
      toast('Đã tạo nhóm chat', 'success')
      onClose()
      navigate(`/messages/${c.conversation_id}`)
    },
    onError: (e: Error) => setErr(e.message),
  })

  function toggle(id: number) {
    setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]))
  }

  return (
    <Modal open={open} onClose={onClose} title="Tạo nhóm chat">
      <div>
        <label className="label">Tên nhóm</label>
        <input className="input" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} />
      </div>
      <div>
        <label className="label">Thêm thành viên ({picked.length}/tối thiểu 2)</label>
        <div className="max-h-56 overflow-y-auto space-y-0.5">
          {friends.isPending && <CardSkeleton />}
          {friends.isError && <ErrorBox error={friends.error} onRetry={() => friends.refetch()} />}
          {friends.data?.items.map((f) => (
            <label key={f.user_id} className="flex items-center gap-2.5 rounded-md px-2 py-1.5 hover:bg-hoverBg/60 cursor-pointer">
              <input type="checkbox" checked={picked.includes(f.user_id)} onChange={() => toggle(f.user_id)} />
              <Avatar src={f.avatar_url} name={f.full_name} size={30} />
              <span className="text-sm truncate">{f.full_name}</span>
            </label>
          ))}
          {friends.isSuccess && friends.data.items.length === 0 && (
            <p className="text-xs text-textMuted px-2 py-3">Chưa có bạn bè — kết bạn trước để tạo nhóm.</p>
          )}
        </div>
      </div>
      {err && <p className="error-text">{err}</p>}
      <div className="flex gap-2 justify-end">
        <button className="btn-ghost" onClick={onClose}>Huỷ</button>
        <button
          className="btn-primary"
          disabled={!name.trim() || picked.length < 2 || create.isPending}
          onClick={() => create.mutate()}
        >
          {create.isPending ? 'Đang tạo...' : 'Tạo nhóm'}
        </button>
      </div>
    </Modal>
  )
}

// Kho trò chuyện ẩn: mở bằng PIN -> xem danh sách -> bỏ ẩn
function HiddenChats() {
  const qc = useQueryClient()
  const [unlocked, setUnlocked] = useState(false)
  const [pinOpen, setPinOpen] = useState(false)
  const [pin, setPin] = useState('')
  const [err, setErr] = useState<string | null>(null)

  const hidden = useQuery({ queryKey: ['conv-hidden'], queryFn: convApi.hidden, enabled: unlocked })
  const unlock = useMutation({
    mutationFn: () => convApi.unlock(pin),
    onSuccess: () => {
      setPinOpen(false); setPin(''); setErr(null); setUnlocked(true)
    },
    onError: (e: Error) => setErr(e.message),
  })
  const unhide = useMutation({
    mutationFn: (id: number) => convApi.unhide(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['conv-hidden'] })
      qc.invalidateQueries({ queryKey: ['conversations'] })
      toast('Đã bỏ ẩn cuộc trò chuyện', 'success')
    },
    onError: (e: Error) => toast(e.message, 'error'),
  })

  return (
    <>
      {!unlocked ? (
        <button className="btn-ghost text-sm flex items-center gap-2" onClick={() => setPinOpen(true)}>
          <Lock size={15} /> Trò chuyện ẩn
        </button>
      ) : (
        <div className="card space-y-1">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold text-sm flex items-center gap-2">
              <Lock size={14} /> Trò chuyện ẩn
            </h3>
            <button className="text-xs text-textMuted hover:underline" onClick={() => {
                setUnlocked(false)
                qc.removeQueries({ queryKey: ['conv-hidden'] })
                convApi.lock().catch((e: Error) => toast(`Chưa khoá được kho trên máy chủ: ${e.message}`, 'error'))
              }}>
              Khoá lại
            </button>
          </div>
          {hidden.isPending && <CardSkeleton />}
          {hidden.isError && <ErrorBox error={hidden.error} onRetry={() => hidden.refetch()} />}
          {hidden.isSuccess && (hidden.data.items?.length ?? 0) === 0 && (
            <p className="text-xs text-textMuted">Không có cuộc trò chuyện nào đang ẩn.</p>
          )}
          {hidden.data?.items?.map((c) => (
            <div key={c.conversation_id} className="flex items-center gap-3 py-1.5">
              <Avatar src={c.display_avatar_url} name={c.display_name} size={36} />
              <span className="flex-1 truncate text-sm font-medium">{c.display_name}</span>
              <button
                className="btn-ghost text-xs"
                disabled={unhide.isPending}
                onClick={() => unhide.mutate(c.conversation_id)}
              >
                Bỏ ẩn
              </button>
            </div>
          ))}
        </div>
      )}

      <Modal open={pinOpen} onClose={() => setPinOpen(false)} title="Mở kho trò chuyện ẩn">
        <p className="text-xs text-textMuted">Nhập mã PIN đã đặt trong Cài đặt → Bảo mật.</p>
        <input
          type="password" inputMode="numeric" className="input" maxLength={8} autoFocus
          placeholder="PIN (4-8 chữ số)"
          value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
          onKeyDown={(e) => e.key === 'Enter' && pin.length >= 4 && unlock.mutate()}
        />
        {err && <p className="error-text">{err}</p>}
        <div className="flex gap-2 justify-end">
          <button className="btn-ghost" onClick={() => setPinOpen(false)}>Huỷ</button>
          <button
            className="btn-primary"
            disabled={pin.length < 4 || unlock.isPending}
            onClick={() => unlock.mutate()}
          >
            {unlock.isPending ? 'Đang mở...' : 'Mở khoá'}
          </button>
        </div>
      </Modal>
    </>
  )
}

// Backend bug (probe live 2026-12-27): POST /conversations/direct trả 500 thay vì trả
// conversation cũ khi direct conv với user đó ĐÃ tồn tại. Fallback: quét danh sách conv
// direct rồi kiểm members để tìm conv hiện có với target user.
async function findExistingDirect(targetUserId: number): Promise<number | null> {
  try {
    const list = await convApi.list(null, 50)
    const directs = (list.items ?? []).filter((c) => c.type === 'DIRECT')
    const checks = await Promise.all(
      directs.map(async (c) => {
        try {
          const mems = await convApi.members(c.conversation_id)
          return { id: c.conversation_id, has: (mems.items ?? []).some((m) => m.user_id === targetUserId) }
        } catch {
          return { id: c.conversation_id, has: false }
        }
      }),
    )
    return checks.find((x) => x.has)?.id ?? null
  } catch {
    return null
  }
}

export default function MessagesPage() {
  const qc = useQueryClient()
  const navigate = useNavigate()
  const { id: routeId } = useParams()
  const [searchParams] = useSearchParams()
  const [groupOpen, setGroupOpen] = useState(false)
  const [kw, setKw] = useState('')
  const [newErr, setNewErr] = useState<string | null>(null)

  // /messages/new?to=<userId>: tạo (hoặc lấy) direct conv rồi replace sang URL canonical
  const targetUserId = routeId === 'new' ? searchParams.get('to') : null
  useEffect(() => {
    if (!targetUserId) return
    let alive = true
    const uid = Number(targetUserId)
    convApi
      .createDirect(uid)
      .then((conv) => {
        if (alive) navigate(`/messages/${conv.conversation_id}`, { replace: true })
      })
      .catch(async (e: Error) => {
        const found = await findExistingDirect(uid)
        if (!alive) return
        if (found) navigate(`/messages/${found}`, { replace: true })
        else setNewErr(e.message)
      })
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [targetUserId])

  // Chọn hội thoại theo URL — canonical, back/forward + share link hoạt động tự nhiên
  const selectedId = routeId && routeId !== 'new' ? Number(routeId) : null
  const q = useConversations()
  const sentinel = useInfiniteScroll(q)

  // Ẩn conversation vào kho bí mật
  const hide = useMutation({
    mutationFn: (id: number) => convApi.hide(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['conversations'] })
      toast('Đã ẩn cuộc trò chuyện', 'success')
    },
    onError: (e: Error) => toast(e.message, 'error'),
  })

  const items = q.data?.pages.flatMap((p) => p.items) ?? []
  const filtered = kw.trim()
    ? items.filter((c) => (c.display_name ?? '').toLowerCase().includes(kw.trim().toLowerCase()))
    : items
  const sel = items.find((c) => c.conversation_id === selectedId) ?? null

  // URL là nguồn chân lý duy nhất — click hội thoại điều hướng sang /messages/:id
  function pick(c: Conversation) {
    navigate(`/messages/${c.conversation_id}`)
  }

  return (
    <div className={`flex ${routeId ? 'h-[calc(100dvh-56px)]' : 'h-[calc(100dvh-108px)]'} lg:h-[calc(100dvh-56px)]`}>
      {/* Cột trái: danh sách hội thoại */}
      <aside className={`w-full min-h-0 lg:w-[340px] lg:shrink-0 lg:border-r lg:border-border bg-surface flex-col ${routeId ? 'hidden lg:flex' : 'flex'}`}>
        <div className="p-3 space-y-3">
          <div className="flex items-center justify-between">
            <h1 className="text-2xl font-bold">Đoạn chat</h1>
            <div className="flex items-center gap-1">
              <HiddenChats />
              <button className="nav-btn !w-9 !h-9" title="Tạo nhóm" onClick={() => setGroupOpen(true)}>
                <Users size={17} />
              </button>
            </div>
          </div>
          <div className="relative">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-textMuted pointer-events-none" />
            <input
              className="input-pill !pl-9"
              placeholder="Tìm cuộc trò chuyện"
              aria-label="Tìm cuộc trò chuyện"
              value={kw}
              onChange={(e) => setKw(e.target.value)}
            />
          </div>
        </div>
        <div className="flex-1 overflow-y-auto fb-scroll px-2 pb-2">
          {q.isPending && <CardSkeleton />}
          {q.isError && <ErrorBox error={q.error} onRetry={() => q.refetch()} />}
          {q.isSuccess && items.length === 0 && (
            <EmptyState icon={<Mail size={32} />}>
              Chưa có cuộc trò chuyện nào. Vào trang cá nhân của bạn bè để bắt đầu nhắn tin.
            </EmptyState>
          )}
          {q.isSuccess && items.length > 0 && filtered.length === 0 && (
            <p className="text-sm text-textMuted text-center py-8">Không tìm thấy cuộc trò chuyện nào.</p>
          )}
          {filtered.map((c) => (
            <div
              key={c.conversation_id}
              className={`group flex items-center rounded-lg pr-1 transition-colors duration-150 ${
                selectedId === c.conversation_id ? 'bg-primary/10' : 'hover:bg-hoverBg'
              }`}
            >
              <button className="flex-1 min-w-0 flex items-center gap-3 px-2 py-2 text-left" onClick={() => pick(c)}>
              <Avatar src={c.display_avatar_url} name={c.display_name} size={48} />
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <span className={`truncate ${c.unread_count > 0 ? 'font-bold' : 'font-medium'}`}>{c.display_name}</span>
                  {c.last_message && (
                    <span className="text-xs text-textMuted shrink-0">{timeAgo(c.last_message.created_at)}</span>
                  )}
                </div>
                <div className="flex items-center gap-1.5">
                  <span className={`text-sm truncate flex-1 ${c.unread_count > 0 ? 'text-text font-semibold' : 'text-textMuted'}`}>
                    {c.last_message ? c.last_message.content || (c.last_message.message_type === 'VIDEO' ? 'Đã gửi video' : 'Đã gửi ảnh') : 'Chưa có tin nhắn'}
                  </span>
                  {c.unread_count > 0 && <span className="w-2.5 h-2.5 rounded-full bg-primary shrink-0" />}
                </div>
              </div>
              </button>
              <button
                className="p-2 rounded-full text-textMuted hover:bg-secondaryBtn shrink-0 lg:opacity-0 group-hover:opacity-100 focus-visible:opacity-100"
                title="Ẩn vào kho bí mật"
                aria-label={`Ẩn cuộc trò chuyện với ${c.display_name ?? ''}`}
                onClick={() => hide.mutate(c.conversation_id)}
              >
                <EyeOff size={15} />
              </button>
            </div>
          ))}
          <div ref={sentinel} className="py-2 flex justify-center">
            {q.isFetchingNextPage && <Spinner label="" />}
          </div>
        </div>
      </aside>

      {/* Cột giữa: khung chat — desktop luôn hiển thị; mobile chỉ khi đã chọn hội thoại */}
      <section className={`flex-1 flex-col min-w-0 min-h-0 bg-surface ${selectedId || routeId === 'new' ? 'flex' : 'hidden'} lg:flex`}>
        {/* ChatThread tự có nút quay lại; chỉ màn "đang mở" cần nút riêng */}
        {routeId === 'new' && (
          <div className="lg:hidden px-3 pt-2">
            <button className="btn-ghost text-sm" onClick={() => navigate('/messages')}>← Đoạn chat</button>
          </div>
        )}
        {routeId === 'new' ? (
          <div className="flex-1 flex flex-col items-center justify-center gap-3 p-4">
            {newErr ? <ErrorBox error={new Error(newErr)} /> : <Spinner label="Đang mở cuộc trò chuyện..." />}
          </div>
        ) : selectedId ? (
          <div className="flex-1 min-h-0">
            <ChatThread key={selectedId} conversationId={selectedId} />
          </div>
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center text-textMuted gap-3">
            <MessageSquareText size={40} strokeWidth={1.5} />
            <p className="text-sm">Chọn một cuộc trò chuyện để bắt đầu nhắn tin</p>
          </div>
        )}
      </section>

      {/* Cột phải: thông tin người chat (xl) */}
      {sel && (
        <aside className="hidden xl:flex w-[300px] shrink-0 border-l border-border bg-surface flex-col items-center py-6 gap-2">
          <Avatar src={sel.display_avatar_url} name={sel.display_name} size={80} />
          <div className="text-lg font-semibold text-center px-4">{sel.display_name}</div>
          <div className="text-xs text-textMuted">
            {sel.type === 'GROUP' ? `Nhóm · ${sel.member_count} thành viên` : 'Trò chuyện trực tiếp'}
          </div>
        </aside>
      )}

      <CreateGroupModal open={groupOpen} onClose={() => setGroupOpen(false)} />
    </div>
  )
}
