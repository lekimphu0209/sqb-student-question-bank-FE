import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { Client } from '@stomp/stompjs'
import {
  CornerUpLeft, Expand, EyeOff, ImagePlus, LogOut, Minus, MoreHorizontal, Pencil, Trash2, Undo2, Users, X,
} from 'lucide-react'
import { convApi, friendApi } from '@/api/endpoints'
import type { ChatMessage } from '@/api/types'
import { createChatClient, chatSend, chatRead, chatTyping } from '@/lib/chatSocket'
import { useAuthStore } from '@/store/auth'
import { useChatDock, type ChatDockState } from '@/store/chatDock'
import { applyEmotes, insertAtCursor } from '@/lib/emote'
import { uploadImages, validateImages } from '@/lib/upload'
import { toast } from '@/lib/toast'
import { Avatar, Badge, CardSkeleton, ErrorBox, mediaType, mediaUrl, Modal, Spinner, timeAgo , resolveMediaUrl } from '@/components/ui'
import EmoteButton from '@/components/EmoteButton'

// Modal quản lý thành viên nhóm: xem DS, thêm bạn bè, xoá, đổi vai trò
function MembersModal({ cid, open, onClose }: { cid: number; open: boolean; onClose: () => void }) {
  const me = useAuthStore((s) => s.user)
  const qc = useQueryClient()
  const [picked, setPicked] = useState<number[]>([])

  const members = useQuery({
    queryKey: ['conv-members', cid],
    queryFn: () => convApi.members(cid),
    enabled: open,
  })
  const friends = useQuery({
    queryKey: ['friends-for-group'],
    queryFn: () => friendApi.list(null, 50),
    enabled: open,
  })

  const refresh = () => qc.invalidateQueries({ queryKey: ['conv-members', cid] })
  const add = useMutation({
    mutationFn: () => convApi.addMembers(cid, picked),
    onSuccess: () => {
      setPicked([])
      refresh()
      toast('Đã thêm thành viên', 'success')
    },
    onError: (e: Error) => toast(e.message, 'error'),
  })
  const remove = useMutation({
    mutationFn: (uid: number) => convApi.removeMember(cid, uid),
    onSuccess: refresh,
    onError: (e: Error) => toast(e.message, 'error'),
  })
  const setRole = useMutation({
    mutationFn: ({ uid, role }: { uid: number; role: 'ADMIN' | 'MEMBER' }) => convApi.setMemberRole(cid, uid, role),
    onSuccess: refresh,
    onError: (e: Error) => toast(e.message, 'error'),
  })

  const memberIds = new Set((members.data?.items ?? []).map((m) => m.user_id))
  const candidates = (friends.data?.items ?? []).filter((f) => !memberIds.has(f.user_id))

  return (
    <Modal open={open} onClose={onClose} title="Thành viên nhóm">
      {members.isPending && <CardSkeleton />}
      {members.isError && <ErrorBox error={members.error} onRetry={() => members.refetch()} />}
      <div className="max-h-56 overflow-y-auto space-y-1">
        {members.data?.items.map((m) => (
          <div key={m.user_id} className="flex items-center gap-2.5 rounded-md px-2 py-1.5">
            <Avatar src={m.avatar_url} name={m.full_name} size={30} />
            <span className="text-sm flex-1 truncate">{m.full_name}</span>
            {m.role === 'ADMIN' && <Badge tone="primary">Trưởng nhóm</Badge>}
            {m.user_id !== me?.user_id && (
              <div className="flex gap-1">
                <button
                  className="btn-ghost !p-1 text-xs"
                  title={m.role === 'ADMIN' ? 'Hạ vai trò' : 'Đặt trưởng nhóm'}
                  onClick={() => setRole.mutate({ uid: m.user_id, role: m.role === 'ADMIN' ? 'MEMBER' : 'ADMIN' })}
                >
                  {m.role === 'ADMIN' ? 'Hạ' : 'Admin'}
                </button>
                <button
                  className="btn-ghost !p-1 text-xs text-danger"
                  title="Xoá khỏi nhóm"
                  onClick={() => remove.mutate(m.user_id)}
                >
                  <Trash2 size={13} />
                </button>
              </div>
            )}
          </div>
        ))}
      </div>

      <div>
        <label className="label">Thêm bạn bè vào nhóm ({picked.length})</label>
        <div className="max-h-40 overflow-y-auto space-y-0.5">
          {candidates.map((f) => (
            <label key={f.user_id} className="flex items-center gap-2.5 rounded-md px-2 py-1.5 hover:bg-hoverBg cursor-pointer">
              <input
                type="checkbox"
                checked={picked.includes(f.user_id)}
                onChange={() => setPicked((p) => (p.includes(f.user_id) ? p.filter((x) => x !== f.user_id) : [...p, f.user_id]))}
              />
              <Avatar src={f.avatar_url} name={f.full_name} size={26} />
              <span className="text-sm truncate">{f.full_name}</span>
            </label>
          ))}
          {friends.isSuccess && candidates.length === 0 && (
            <p className="text-xs text-textMuted px-2 py-2">Tất cả bạn bè đã ở trong nhóm.</p>
          )}
        </div>
      </div>
      <div className="flex justify-end gap-2">
        <button className="btn-ghost" onClick={onClose}>Đóng</button>
        <button className="btn-primary" disabled={picked.length === 0 || add.isPending} onClick={() => add.mutate()}>
          {add.isPending ? 'Đang thêm...' : 'Thêm vào nhóm'}
        </button>
      </div>
    </Modal>
  )
}

function normalizeWsMessage(payload: unknown): ChatMessage | null {
  const p = payload as Record<string, any>
  if (!p) return null
  // WsMessageBroadcastDto có thể snake_case hoặc camelCase.
  // Verified live qua probe WS thật 2026-12: sender lồng trong object
  // sender:{user_id, full_name, avatar_url, frame_url} — KHÔNG phải flat sender_id/sender_name.
  const sender = (p.sender && typeof p.sender === 'object' ? p.sender : {}) as Record<string, any>
  const id = Number(p.message_id ?? p.messageId)
  if (!id || Number.isNaN(id)) return null
  return {
    message_id: id,
    sender_id: Number(p.sender_id ?? p.senderId ?? sender.user_id ?? sender.userId ?? 0),
    sender_name: String(p.sender_name ?? p.senderName ?? sender.full_name ?? sender.fullName ?? ''),
    avatar_url: String(p.avatar_url ?? p.avatarUrl ?? sender.avatar_url ?? sender.avatarUrl ?? ''),
    frame_url: String(p.frame_url ?? p.frameUrl ?? sender.frame_url ?? sender.frameUrl ?? ''),
    content: String(p.content ?? ''),
    message_type: (p.message_type ?? p.messageType ?? 'TEXT') as ChatMessage['message_type'],
    media_urls: (p.media_urls ?? p.mediaUrls ?? []) as ChatMessage['media_urls'],
    reply_to_message: (() => {
      const r = p.reply_to_message ?? p.replyToMessage
      return r && typeof r === 'object'
        ? {
            message_id: Number(r.message_id ?? r.messageId ?? 0),
            sender_id: Number(r.sender_id ?? r.senderId ?? 0),
            sender_name: String(r.sender_name ?? r.senderName ?? ''),
            content_preview: String(r.content_preview ?? r.contentPreview ?? ''),
          }
        : null
    })(),
    created_at: String(p.created_at ?? p.createdAt ?? new Date().toISOString()),
    edited: Boolean(p.edited),
    revoked: Boolean(p.revoked),
  }
}

// Khung chat dùng chung: trang /messages 3 cột, cửa sổ nổi, trang /messages/:id
export default function ChatThread({
  conversationId,
  compact = false,
  onClose,
  onExpand,
}: {
  conversationId: number
  compact?: boolean
  onClose?: () => void
  onExpand?: () => void
}) {
  const navigate = useNavigate()
  const me = useAuthStore((s) => s.user)
  const qc = useQueryClient()
  const openDock = useChatDock((s: ChatDockState) => s.open)
  const [convMenu, setConvMenu] = useState(false)
  const [renameOpen, setRenameOpen] = useState(false)
  const [membersOpen, setMembersOpen] = useState(false)
  const [newName, setNewName] = useState('')
  const [text, setText] = useState('')
  const [connected, setConnected] = useState(false)
  const [peerTyping, setPeerTyping] = useState(false)
  const [wsError, setWsError] = useState(false)
  const [menuFor, setMenuFor] = useState<number | null>(null)
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null)
  const [imgFile, setImgFile] = useState<File | null>(null)
  const [sending, setSending] = useState(false)
  const clientRef = useRef<Client | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const imgInputRef = useRef<HTMLInputElement>(null)
  const bottomRef = useRef<HTMLDivElement>(null)
  const typingTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const history = useQuery({
    queryKey: ['messages', conversationId],
    queryFn: () => convApi.messages(conversationId!, null, 50),
    enabled: !!conversationId,
  })

  // STOMP: nhận tin nhắn realtime + typing
  useEffect(() => {
    if (!conversationId) return
    // Client cũ ngắt kết nối bất đồng bộ — bỏ qua event của nó sau khi đã chuyển hội thoại
    let active = true
    setConnected(false)
    const client = createChatClient(
      {
        onConnect: () => {
          if (!active) return
          setConnected(true)
          setWsError(false)
        },
        onDisconnect: () => active && setConnected(false),
        onError: () => active && setWsError(true),
        onMessage: (payload) => {
          if (!active) return
          const m = normalizeWsMessage(payload)
          // /user/queue/messages nhận tin của MỌI hội thoại — chỉ thêm tin thuộc hội thoại đang mở
          const p = payload as Record<string, any> | null
          const msgConvId = p?.conversation_id ?? p?.conversationId
          if (m && msgConvId != null && Number(msgConvId) !== Number(conversationId)) {
            qc.invalidateQueries({ queryKey: ['messages', Number(msgConvId)] })
          } else if (m) {
            qc.setQueryData(['messages', conversationId], (old: any) => {
              if (!old) return old
              if (old.messages?.some((x: ChatMessage) => x.message_id === m.message_id)) return old
              return { ...old, messages: [...(old.messages ?? []), m] }
            })
          }
          qc.invalidateQueries({ queryKey: ['conversations'] })
        },
        onTyping: (payload) => {
          const p = payload as Record<string, any>
          if (p && (p.is_typing ?? p.isTyping)) {
            setPeerTyping(true)
            if (typingTimer.current) clearTimeout(typingTimer.current)
            typingTimer.current = setTimeout(() => setPeerTyping(false), 3000)
          }
        },
      },
      conversationId,
    )
    clientRef.current = client
    return () => {
      active = false
      client.deactivate()
      clientRef.current = null
    }
  }, [conversationId, qc])

  const messages = useMemo(() => {
    const list = history.data?.messages ?? []
    return [...list].sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime())
  }, [history.data])

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
    // Đánh dấu đã đọc tới tin cuối
    const last = messages[messages.length - 1]
    if (last && clientRef.current?.connected) {
      try {
        chatRead(clientRef.current, Number(conversationId), last.message_id)
      } catch {
        // bỏ qua
      }
    }
  }, [messages, conversationId])

  // Meta hội thoại (type DIRECT/GROUP) lấy từ cache danh sách
  const convMeta = qc
    .getQueryData<{ pages: { items: { conversation_id: number; type: string; display_name: string; display_avatar_url?: string }[] }[] }>(['conversations'])
    ?.pages.flatMap((p) => p.items)
    .find((c) => c.conversation_id === conversationId)
  const isGroup = convMeta?.type === 'GROUP'

  // Rời/ẩn xong thì đóng dock hoặc quay về danh sách
  const afterLeave = () => {
    if (onClose) onClose()
    else navigate('/messages')
  }

  // Ẩn hội thoại vào kho bí mật / rời nhóm
  const hideConv = useMutation({
    mutationFn: (cid: number) => convApi.hide(cid),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['conversations'] })
      toast('Đã ẩn cuộc trò chuyện', 'success')
      afterLeave()
    },
    onError: (e: Error) => toast(e.message, 'error'),
  })
  const leaveConv = useMutation({
    mutationFn: (cid: number) => convApi.leave(cid),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['conversations'] })
      toast('Đã rời nhóm', 'success')
      afterLeave()
    },
    onError: (e: Error) => toast(e.message, 'error'),
  })
  const renameConv = useMutation({
    mutationFn: (body: { name: string }) => convApi.updateConv(conversationId!, body),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['conversations'] })
      setRenameOpen(false)
      toast('Đã đổi tên nhóm', 'success')
    },
    onError: (e: Error) => toast(e.message, 'error'),
  })

  // Thu hồi (EVERYONE) hoặc xoá phía mình (ME) qua DELETE /messages/{id}?scope=
  const delMsg = useMutation({
    mutationFn: ({ id, scope }: { id: number; scope: 'ME' | 'EVERYONE' }) => convApi.deleteMessage(id, scope),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['messages', conversationId] }),
    onError: (e: Error) => toast(e.message, 'error'),
  })

  function onTyping(v: string) {
    setText(v)
    const c = clientRef.current
    if (c?.connected && conversationId) {
      try {
        chatTyping(c, Number(conversationId), true)
      } catch {
        // bỏ qua
      }
    }
  }

  async function send() {
    const content = text.trim()
    if ((!content && !imgFile) || !conversationId || sending) return
    const c = clientRef.current
    if (!c?.connected) {
      setWsError(true)
      return
    }
    setSending(true)
    try {
      // Có ảnh: upload trước qua media pipeline (purpose CHAT) rồi gửi message_type IMAGE kèm media_urls
      let mediaUrls: string[] = []
      if (imgFile) {
        mediaUrls = await uploadImages([imgFile], 'CHAT')
      }
      chatSend(c, {
        conversation_id: Number(conversationId),
        content: applyEmotes(content),
        message_type: imgFile ? 'IMAGE' : 'TEXT',
        ...(mediaUrls.length ? { media_urls: mediaUrls, mediaUrls } : {}),
        ...(replyTo ? { reply_to_message_id: replyTo.message_id } : {}),
      })
      setText('')
      setImgFile(null)
      setReplyTo(null)
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Không gửi được ảnh', 'error')
    } finally {
      setSending(false)
    }
  }

  function pickImage(f: File | undefined) {
    if (!f) return
    const msg = validateImages([f], 1)
    if (msg) toast(msg, 'error')
    else setImgFile(f)
  }

  if (history.isPending) return <Spinner />
  const lastOwnId = [...messages].reverse().find((m) => m.sender_id === me?.user_id)?.message_id

  return (
    <div className={`flex flex-col h-full min-h-0 ${compact ? '' : 'card !p-0'}`}>
      {/* Header Messenger: avatar + chấm online + tên, nút ⋯ (và thu nhỏ/mở/đóng khi dock) */}
      <div className="px-3 py-2 border-b border-border flex items-center gap-2 shrink-0">
        {!compact && (
          <button
            className="w-9 h-9 rounded-full hover:bg-hoverBg flex items-center justify-center text-textMuted lg:hidden"
            onClick={() => navigate('/messages')}
            aria-label="Quay lại tin nhắn"
          >
            <X size={17} />
          </button>
        )}
        <div className="relative shrink-0">
          <Avatar src={convMeta?.display_avatar_url} name={convMeta?.display_name ?? '?'} size={36} />
          {connected && (
            <span className="absolute bottom-0 right-0 w-3 h-3 rounded-full bg-success border-2 border-surface" />
          )}
        </div>
        <div className="flex-1 min-w-0 leading-tight">
          <div className="font-semibold truncate text-[15px]">{convMeta?.display_name ?? 'Trò chuyện'}</div>
          <div className={`text-[11px] ${connected ? 'text-success' : 'text-textMuted'}`}>
            {connected ? 'Đang hoạt động' : wsError ? 'Lỗi kết nối realtime' : 'Đang kết nối...'}
          </div>
        </div>
        {!compact && (
          <button
            className="w-8 h-8 rounded-full text-textMuted hover:bg-hoverBg flex items-center justify-center"
            title="Mở cửa sổ chat nổi"
            onClick={() => {
              openDock(conversationId)
              navigate('/messages')
            }}
          >
            <Expand size={16} />
          </button>
        )}
        <div className="relative">
          <button
            className="w-8 h-8 rounded-full flex items-center justify-center text-textMuted hover:bg-hoverBg"
            onClick={() => setConvMenu((v) => !v)}
            aria-label="Tuỳ chọn hội thoại"
          >
            <MoreHorizontal size={17} />
          </button>
          {convMenu && (
            <>
              <div className="fixed inset-0 z-10" onClick={() => setConvMenu(false)} />
              <div className="dropdown absolute right-0 top-full z-20 !p-1 w-52">
                {isGroup && (
                  <button
                    className="dropdown-item w-full text-sm"
                    onClick={() => {
                      setConvMenu(false)
                      setMembersOpen(true)
                    }}
                  >
                    <Users size={14} />Thành viên nhóm
                  </button>
                )}
                {isGroup && (
                  <button
                    className="dropdown-item w-full text-sm"
                    onClick={() => {
                      setConvMenu(false)
                      setNewName(convMeta?.display_name ?? '')
                      setRenameOpen(true)
                    }}
                  >
                    <Pencil size={14} />Đổi tên nhóm
                  </button>
                )}
                <button
                  className="dropdown-item w-full text-sm"
                  onClick={() => {
                    setConvMenu(false)
                    hideConv.mutate(conversationId!)
                  }}
                >
                  <EyeOff size={14} />Ẩn vào kho bí mật
                </button>
                {isGroup && (
                  <button
                    className="dropdown-item w-full text-sm text-danger"
                    onClick={() => {
                      setConvMenu(false)
                      leaveConv.mutate(conversationId!)
                    }}
                  >
                    <LogOut size={14} />Rời nhóm
                  </button>
                )}
              </div>
            </>
          )}
        </div>
        {onExpand && (
          <button
            className="w-8 h-8 rounded-full text-textMuted hover:bg-hoverBg flex items-center justify-center"
            title="Mở toàn trang"
            onClick={onExpand}
          >
            <Expand size={16} />
          </button>
        )}
        {onClose && (
          <button
            className="w-8 h-8 rounded-full text-textMuted hover:bg-hoverBg flex items-center justify-center"
            aria-label="Đóng chat"
            onClick={onClose}
          >
            <Minus size={16} />
          </button>
        )}
      </div>

      <div className={`flex-1 overflow-y-auto fb-scroll ${compact ? 'p-2' : 'p-4'} space-y-0`}>
        {history.isError && <ErrorBox error={history.error} onRetry={() => history.refetch()} />}
        {messages.map((m, i) => {
          const mine = m.sender_id === me?.user_id
          // Gom nhóm tin liên tiếp cùng người gửi: chỉ tin cuối nhóm hiện avatar + bo góc nhỏ
          const prev = messages[i - 1]
          const next = messages[i + 1]
          const prevSame = !!prev && prev.sender_id === m.sender_id && !prev.revoked && !m.revoked
          const nextSame = !!next && next.sender_id === m.sender_id && !m.revoked && !next.revoked
          if (m.revoked) {
            return (
              <div key={m.message_id} className={`text-xs italic text-textMuted ${mine ? 'text-right' : ''} ${prevSame ? 'mt-0.5' : 'mt-2.5'}`}>
                Tin nhắn đã bị thu hồi
              </div>
            )
          }
          const menu = (
            <div className="relative self-center">
              <button
                className="btn-ghost !p-1 text-textMuted opacity-0 transition group-hover:opacity-100"
                onClick={() => setMenuFor(menuFor === m.message_id ? null : m.message_id)}
                aria-label="Tuỳ chọn tin nhắn"
              >
                <MoreHorizontal size={16} />
              </button>
              {menuFor === m.message_id && (
                <div className={`dropdown absolute ${mine ? 'right-0' : 'left-0'} top-full z-20 !p-1 w-44`}>
                  <button
                    className="dropdown-item w-full text-sm"
                    onClick={() => {
                      setMenuFor(null)
                      setReplyTo(m)
                      inputRef.current?.focus()
                    }}
                  >
                    <CornerUpLeft size={14} />Trả lời
                  </button>
                  {mine && (
                    <button
                      className="dropdown-item w-full text-sm"
                      onClick={() => {
                        setMenuFor(null)
                        delMsg.mutate({ id: m.message_id, scope: 'EVERYONE' })
                      }}
                    >
                      <Undo2 size={14} />Thu hồi
                    </button>
                  )}
                  <button
                    className="dropdown-item w-full text-sm text-danger"
                    onClick={() => {
                      setMenuFor(null)
                      delMsg.mutate({ id: m.message_id, scope: 'ME' })
                    }}
                  >
                    <Trash2 size={14} />Xoá với tôi
                  </button>
                </div>
              )}
            </div>
          )
          // Bo góc Messenger: phía người gửi nhỏ khi liên tiếp
          const radius = mine
            ? `${prevSame ? 'rounded-tr-[6px]' : ''} ${nextSame ? 'rounded-br-[6px]' : ''}`
            : `${prevSame ? 'rounded-tl-[6px]' : ''} ${nextSame ? 'rounded-bl-[6px]' : ''}`
          return (
            <div key={m.message_id} className={`flex gap-1.5 group items-end ${mine ? 'justify-end' : ''} ${prevSame ? 'mt-[2px]' : 'mt-3'}`}>
              {!mine && (nextSame ? <span className="w-[28px] shrink-0" /> : <Avatar src={m.avatar_url} name={m.sender_name} size={28} />)}
              {mine && menu}
              <div className={`max-w-[70%] ${mine ? 'bubble-out' : 'bubble-in'} ${radius} px-3 py-1.5 text-[15px]`}>
                {m.reply_to_message && (
                  <div className={`text-xs mb-1 opacity-70 border-l-2 pl-2 ${mine ? 'border-white/50' : 'border-border'}`}>
                    {m.reply_to_message.sender_name}: {m.reply_to_message.content_preview}
                  </div>
                )}
                <div className="whitespace-pre-wrap break-words">{m.content}</div>
                {m.media_urls?.map((media, i) =>
                  mediaType(media) === 'VIDEO' ? (
                    <video key={i} src={resolveMediaUrl(mediaUrl(media)) ?? ''} controls preload="metadata" className="mt-1 max-h-48 rounded bg-black" />
                  ) : (
                    <img key={i} src={resolveMediaUrl(mediaUrl(media)) ?? ''} alt="" className="mt-1 max-h-48 rounded" />
                  ),
                )}
                {!nextSame && (
                  <div className={`text-[10px] mt-0.5 ${mine ? 'text-white/70' : 'text-textMuted'}`}>
                    {timeAgo(m.created_at)}{m.edited ? ' · đã sửa' : ''}
                  </div>
                )}
              </div>
              {!mine && menu}
            </div>
          )
        })}
        {peerTyping && (
          <div className="flex gap-1.5 items-end mt-1">
            <Avatar src={convMeta?.display_avatar_url} name={convMeta?.display_name ?? '?'} size={28} />
            <div className="bubble-in px-3.5 py-2.5 flex items-center gap-1">
              <span className="typing-dot" />
              <span className="typing-dot" />
              <span className="typing-dot" />
            </div>
          </div>
        )}
        {/* "Đã gửi" nhỏ dưới tin cuối của mình như Messenger */}
        {lastOwnId !== undefined && !peerTyping && (
          <div className="text-right text-[10px] text-textMuted mt-0.5">
            {connected ? 'Đã gửi' : 'Đang kết nối...'}
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      {replyTo && (
        <div className="px-3 py-2 border-t border-border flex items-center gap-2 text-xs text-textMuted">
          <CornerUpLeft size={13} className="shrink-0" />
          <span className="flex-1 min-w-0 truncate">
            Trả lời <b>{replyTo.sender_name}</b>: {replyTo.content}
          </span>
          <button className="btn-ghost !p-1" onClick={() => setReplyTo(null)} aria-label="Huỷ trả lời">
            <X size={14} />
          </button>
        </div>
      )}
      {/* Preview ảnh đính kèm trước khi gửi */}
      {imgFile && (
        <div className="px-3 pt-2 shrink-0">
          <div className="relative inline-block">
            <img src={URL.createObjectURL(imgFile)} alt="" className="h-16 rounded" />
            <button
              className="absolute -top-2 -right-2 w-5 h-5 rounded-full bg-surface border border-border text-textMuted flex items-center justify-center"
              onClick={() => setImgFile(null)}
              aria-label="Bỏ ảnh"
            >
              <X size={12} />
            </button>
          </div>
        </div>
      )}
      <div className={`${compact ? 'p-2' : 'p-3'} border-t border-border flex gap-2 items-center shrink-0`}>
        <input
          ref={imgInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            pickImage(e.target.files?.[0])
            e.target.value = ''
          }}
        />
        <button
          className="w-9 h-9 rounded-full text-primary hover:bg-hoverBg flex items-center justify-center shrink-0 transition-colors duration-150"
          onClick={() => imgInputRef.current?.click()}
          aria-label="Gửi ảnh"
        >
          <ImagePlus size={19} />
        </button>
        <input
          ref={inputRef}
          className="input-pill"
          placeholder={connected ? 'Aa' : 'Đang kết nối realtime...'}
          value={text}
          onChange={(e) => onTyping(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && send()}
        />
        <EmoteButton onPick={(emoji) => { setText((t) => insertAtCursor(inputRef.current, t, emoji)); inputRef.current?.focus() }} />
        <button
          className="w-9 h-9 rounded-full bg-primary text-white flex items-center justify-center shrink-0 hover:bg-primaryHover transition-colors duration-150 disabled:opacity-50"
          onClick={send}
          disabled={sending || (!text.trim() && !imgFile) || !connected}
          aria-label="Gửi"
        >
          <svg viewBox="0 0 24 24" width="17" height="17" fill="currentColor"><path d="M2 21l21-9L2 3v7l15 2-15 2v7z" /></svg>
        </button>
      </div>

      {conversationId && <MembersModal cid={conversationId} open={membersOpen} onClose={() => setMembersOpen(false)} />}

      <Modal open={renameOpen} onClose={() => setRenameOpen(false)} title="Đổi tên nhóm">
        <input
          className="input" autoFocus maxLength={80}
          value={newName} onChange={(e) => setNewName(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && newName.trim() && renameConv.mutate({ name: newName.trim() })}
        />
        <div className="flex gap-2 justify-end">
          <button className="btn-ghost" onClick={() => setRenameOpen(false)}>Huỷ</button>
          <button
            className="btn-primary"
            disabled={!newName.trim() || renameConv.isPending}
            onClick={() => renameConv.mutate({ name: newName.trim() })}
          >
            {renameConv.isPending ? 'Đang lưu...' : 'Lưu'}
          </button>
        </div>
      </Modal>
    </div>
  )
}
