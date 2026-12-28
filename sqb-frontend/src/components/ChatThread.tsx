import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { Client } from '@stomp/stompjs'
import {
  AlertCircle, ArrowDown, ArrowLeft, CornerUpLeft, EyeOff, FileText, ImageOff, LogOut, Maximize2, Minus,
  MoreHorizontal, Paperclip, Pencil, PictureInPicture2, SendHorizontal, Trash2, Undo2, Users, X,
} from 'lucide-react'
import { convApi } from '@/api/endpoints'
import type { ChatMessage, MediaItem, MessageList } from '@/api/types'
import { joinChat, chatSend, chatRead, chatTyping } from '@/lib/chatSocket'
import { normalizeWsMessage, wsConversationId, wsEvent } from '@/lib/chatMessage'
import { markConversationRead, useConversations } from '@/lib/conversations'
import { usePresence } from '@/lib/presence'
import { useAuthStore } from '@/store/auth'
import { useChatDock } from '@/store/chatDock'
import { useChatOutbox, type OutboxItem } from '@/store/chatOutbox'
import { applyEmotes, insertAtCursor } from '@/lib/emote'
import {
  CHAT_ACCEPT, chatFileKind, chatPurpose, docMessage, MAX_CHAT_FILES, messageSummary, parseDocMessage, validateChatFile, withType,
} from '@/lib/chatFiles'
import { previewUrl, shrinkImage, uploadImages } from '@/lib/upload'
import { toast } from '@/lib/toast'
import { LIMITS } from '@/lib/validation'
import { Avatar, ConfirmModal, ErrorBox, mediaType, mediaUrl, Modal, resolveMediaUrl, Spinner } from '@/components/ui'
import ChatMembersModal from '@/components/ChatMembersModal'
import EmoteButton from '@/components/EmoteButton'
import Lightbox from '@/components/Lightbox'
import RichText from '@/components/RichText'

const PAGE_SIZE = 50
const ACK_TIMEOUT = 10_000
// Backend không phải lúc nào cũng phát lại tin cho chính người gửi, nên hỏi lịch sử sớm ở các mốc này
// thay vì để người dùng nhìn "Đang gửi..." tới hết ACK_TIMEOUT
const ACK_CHECKS = [500, 1_200, 2_500, 5_000, 8_000]
const GROUP_GAP = 10 * 60_000 // tin cách nhau quá 10 phút thì tách nhóm

type Row = ChatMessage & { local?: OutboxItem }

const time = (iso: string) => new Date(iso).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })

function dayLabel(iso: string) {
  const d = new Date(iso)
  const today = new Date()
  const yesterday = new Date()
  yesterday.setDate(today.getDate() - 1)
  if (d.toDateString() === today.toDateString()) return 'Hôm nay'
  if (d.toDateString() === yesterday.toDateString()) return 'Hôm qua'
  return d.toLocaleDateString('vi-VN', { weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric' })
}

// Gộp tin mới vào danh sách đang có theo message_id (bản mới ghi đè bản cũ)
function mergeMessages(old: ChatMessage[], incoming: ChatMessage[]) {
  const byId = new Map(old.map((m) => [m.message_id, m]))
  for (const m of incoming) byId.set(m.message_id, m)
  return [...byId.values()]
}

function IconBtn({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      className="w-9 h-9 rounded-full text-primary hover:bg-hoverBg flex items-center justify-center shrink-0 transition-colors duration-150"
      title={label}
      aria-label={label}
      onClick={onClick}
    >
      {children}
    </button>
  )
}

async function uploadOne(f: File): Promise<string[]> {
  const kind = chatFileKind(f)!
  const file = await shrinkImage(f)
  if (kind === 'IMAGE' && file.size > LIMITS.maxImageBytes) throw new Error(`Ảnh "${f.name}" vượt quá 4MB và không thu nhỏ được.`)
  return uploadImages([file], chatPurpose(kind))
}

function DocCard({ name, url, note }: { name: string; url: string; note: string }) {
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer nofollow"
      className="flex items-center gap-3 max-w-full rounded-2xl border border-border bg-secondaryBtn text-text px-3 py-2.5 text-sm hover:bg-secondaryBtnHover"
    >
      <span className="w-10 h-10 shrink-0 rounded-full bg-surface text-primary flex items-center justify-center"><FileText size={18} /></span>
      <span className="min-w-0 text-left leading-tight">
        <span className="block font-semibold line-clamp-2 [overflow-wrap:anywhere]">{name}</span>
        <span className="block text-xs text-textMuted truncate">{note}</span>
      </span>
    </a>
  )
}

function MessageMedia({ media, onOpen }: { media: MediaItem | string; onOpen: (url: string) => void }) {
  const url = resolveMediaUrl(mediaUrl(media)) ?? ''
  const type = mediaType(media)
  const [broken, setBroken] = useState(false)
  if (type === 'VIDEO') {
    return <video src={url} controls preload="metadata" className="max-h-72 max-w-full rounded-2xl bg-black" />
  }
  if (type === 'DOCUMENT') {
    return <DocCard name="Tệp đính kèm" url={url} note="Bấm để mở" />
  }
  if (broken)
    return (
      <span className="bubble-in px-3 py-2 text-sm text-textMuted flex items-center gap-2">
        <ImageOff size={16} /> Không tải được ảnh
      </span>
    )
  return (
    <button type="button" onClick={() => onOpen(url)} aria-label="Xem ảnh">
      <img src={url} onError={() => setBroken(true)} alt="Ảnh trong tin nhắn" className="max-h-72 max-w-full rounded-2xl border border-border object-cover" />
    </button>
  )
}

// Khung chat dùng chung cho trang /messages/:id ("page") và cửa sổ nổi ("dock").
// Nơi gọi phải đặt key={conversationId} để nháp/trả lời/ảnh không lẫn sang hội thoại khác.
export default function ChatThread({
  conversationId,
  variant = 'page',
  onClose,
  onMinimize,
  onExpand,
}: {
  conversationId: number
  variant?: 'page' | 'dock'
  onClose?: () => void
  onMinimize?: () => void
  onExpand?: () => void
}) {
  const dock = variant === 'dock'
  const navigate = useNavigate()
  const me = useAuthStore((s) => s.user)
  const myId = me?.user_id ?? 0
  const qc = useQueryClient()
  const openDock = useChatDock((s) => s.open)
  const outbox = useChatOutbox((s) => s.items)

  const [convMenu, setConvMenu] = useState(false)
  const [renameOpen, setRenameOpen] = useState(false)
  const [membersOpen, setMembersOpen] = useState(false)
  const [newName, setNewName] = useState('')
  const [text, setText] = useState('')
  const [connected, setConnected] = useState(false)
  const [peerTyping, setPeerTyping] = useState(false)
  const [menuFor, setMenuFor] = useState<number | null>(null)
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null)
  const [files, setFiles] = useState<File[]>([])
  const [dragging, setDragging] = useState(false)
  const [asking, setAsking] = useState<'leave' | { id: number; scope: 'ME' | 'EVERYONE' } | null>(null)
  const [uploading, setUploading] = useState(false)
  const [lightbox, setLightbox] = useState<string | null>(null)
  const [atBottom, setAtBottom] = useState(true)
  const [loadingOlder, setLoadingOlder] = useState(false)

  const clientRef = useRef<Client | null>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  // Bản mới nhất của files, để dán và thả tệp sát nhau không ghi đè lên nhau
  const filesRef = useRef<File[]>([])
  const updateFiles = (list: File[]) => {
    filesRef.current = list
    setFiles(list)
  }
  const sendLock = useRef(false)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const atBottomRef = useRef(true)
  const lastTop = useRef(0)
  const keepOffset = useRef<number | null>(null)
  const peerTypingTimer = useRef<ReturnType<typeof setTimeout>>()
  const myTypingTimer = useRef<ReturnType<typeof setTimeout>>()
  const lastTypingSent = useRef(0)
  const lastRead = useRef(0)

  const queryKey = useMemo(() => ['messages', conversationId], [conversationId])
  const history = useQuery({
    queryKey,
    queryFn: () => convApi.messages(conversationId, null, PAGE_SIZE),
  })

  const patchMessages = useCallback(
    (fn: (list: ChatMessage[]) => ChatMessage[]) =>
      qc.setQueryData<MessageList>(queryKey, (old) => (old ? { ...old, messages: fn(old.messages ?? []) } : old)),
    [qc, queryKey],
  )

  // Kéo trang mới nhất rồi gộp vào cache (không làm mất các tin cũ đã cuộn tải)
  const syncLatest = useCallback(async () => {
    const latest = await convApi.messages(conversationId, null, PAGE_SIZE)
    const list = latest.messages ?? []
    patchMessages((old) => mergeMessages(old, list))
    useChatOutbox.getState().reconcile(conversationId, myId, list)
  }, [conversationId, myId, patchMessages])

  // Đẩy các tin đang chờ của hội thoại này lên server
  // client truyền vào khi khung chat đã đóng trong lúc đang tải tệp lên: vẫn gửi nốt qua kết nối chung
  const flush = useCallback((client?: Client | null) => {
    const c = clientRef.current ?? client
    if (!c?.connected) return
    const box = useChatOutbox.getState()
    for (const it of box.items) {
      if (it.conversationId !== conversationId || it.userId !== myId || it.status !== 'queued') continue
      try {
        chatSend(c, {
          conversation_id: conversationId,
          content: it.content,
          message_type: it.type,
          ...(it.mediaUrls.length ? { media_urls: it.mediaUrls, mediaUrls: it.mediaUrls } : {}),
          ...(it.replyTo ? { reply_to_message_id: it.replyTo.message_id } : {}),
        })
        box.patch(it.localId, { status: 'sending', sentAt: Date.now() })
      } catch {
        return // socket vừa rớt — giữ nguyên trong hàng đợi, lần nối sau gửi tiếp
      }
    }
  }, [conversationId, myId])

  useEffect(() => {
    let alive = true
    let everConnected = false

    const receive = (payload: unknown) => {
      const p = (payload ?? {}) as Record<string, any>
      const cid = wsConversationId(payload)
      const kind = wsEvent(payload)
      if (kind === 'read') return
      if (kind === 'typing') {
        const uid = Number(p.user_id ?? p.sender_id ?? p.sender?.user_id ?? 0)
        if ((cid !== null && cid !== conversationId) || uid === myId) return
        const typing = !!(p.typing ?? p.is_typing)
        clearTimeout(peerTypingTimer.current)
        setPeerTyping(typing)
        if (typing) peerTypingTimer.current = setTimeout(() => setPeerTyping(false), 6000)
        return
      }
      qc.invalidateQueries({ queryKey: ['conversations'] })
      if (kind === 'group') {
        if (cid !== conversationId) return
        qc.invalidateQueries({ queryKey: ['conv-members', conversationId] })
        syncLatest().catch(() => {})
        return
      }
      if (kind === 'revoked') {
        const id = Number(p.message_id)
        if (cid === conversationId) patchMessages((old) => old.map((x) => (x.message_id === id ? { ...x, revoked: true } : x)))
        return
      }
      const m = normalizeWsMessage(payload)
      if (!m) return
      if (cid === conversationId) {
        patchMessages((old) => {
          return old.some((x) => x.message_id === m.message_id) ? old : [...old, m]
        })
        setPeerTyping(false)
      } else if (cid === null) {
        // /user/queue nhận tin của MỌI hội thoại; không rõ thuộc đâu thì hỏi lại server thay vì đoán
        syncLatest().catch(() => {})
      }
    }

    const { client, leave } = joinChat(
      {
        onConnect: () => {
          if (!alive) return
          setConnected(true)
          flush()
          // Bù các tin lỡ mất trong lúc rớt mạng
          if (everConnected) syncLatest().catch(() => {})
          everConnected = true
        },
        onDisconnect: () => alive && setConnected(false),
        onMessage: (p) => alive && receive(p),
        onTopic: (p) => alive && receive(p),
      },
      conversationId,
    )
    clientRef.current = client
    return () => {
      alive = false
      clearTimeout(peerTypingTimer.current)
      clearTimeout(myTypingTimer.current)
      leave()
      clientRef.current = null
    }
  }, [conversationId, myId, qc, flush, patchMessages, syncLatest])

  const messages = useMemo(
    () => [...(history.data?.messages ?? [])].sort((a, b) => a.message_id - b.message_id),
    [history.data],
  )
  const lastId = messages[messages.length - 1]?.message_id ?? 0

  useEffect(() => {
    useChatOutbox.getState().reconcile(conversationId, myId, messages)
  }, [messages, conversationId, myId])

  const pending = useMemo(
    () => outbox.filter((x) => x.conversationId === conversationId && x.userId === myId),
    [outbox, conversationId, myId],
  )

  // Server chưa phát lại tin: hỏi lịch sử theo ACK_CHECKS; quá hạn vẫn không có thì báo lỗi để người dùng gửi lại
  const hasSending = pending.some((x) => x.status === 'sending')
  useEffect(() => {
    if (!hasSending) return
    let busy = false
    const checked = new Map<string, number>() // localId -> số mốc đã hỏi
    const t = setInterval(async () => {
      const late = () =>
        useChatOutbox.getState().items.filter(
          (x) => x.conversationId === conversationId && x.status === 'sending' && Date.now() - x.sentAt > ACK_TIMEOUT,
        )
      const ids = late().map((x) => x.localId)
      const due = useChatOutbox.getState().items.filter((x) => {
        if (x.conversationId !== conversationId || x.status !== 'sending') return false
        const age = Date.now() - x.sentAt
        return ACK_CHECKS.filter((ms) => age >= ms).length > (checked.get(x.localId) ?? 0)
      })
      if (busy || (ids.length === 0 && due.length === 0)) return
      for (const x of due) checked.set(x.localId, ACK_CHECKS.filter((ms) => Date.now() - x.sentAt >= ms).length)
      busy = true
      await syncLatest().catch(() => {})
      for (const x of late()) if (ids.includes(x.localId)) useChatOutbox.getState().patch(x.localId, { status: 'failed' })
      busy = false
    }, 150)
    return () => clearInterval(t)
  }, [hasSending, conversationId, syncLatest])

  const rows: Row[] = useMemo(
    () => [
      ...messages,
      ...pending.map((it, i) => ({
        message_id: -(i + 1),
        sender_id: myId,
        sender_name: '',
        avatar_url: '',
        frame_url: '',
        content: it.content,
        message_type: it.type,
        media_urls: it.mediaUrls.map((url) => ({ key: '', url, type: it.type === 'VIDEO' ? ('VIDEO' as const) : ('IMAGE' as const) })),
        reply_to_message: it.replyTo,
        created_at: it.createdAt,
        edited: false,
        revoked: false,
        local: it,
      })),
    ],
    [messages, pending, myId],
  )

  // ---- Cuộn: chỉ bám đáy khi người dùng đang ở đáy; tải tin cũ thì giữ nguyên vị trí đọc ----
  const scrollToBottom = useCallback((smooth = false) => {
    const el = listRef.current
    el?.scrollTo({ top: el.scrollHeight, behavior: smooth ? 'smooth' : 'auto' })
  }, [])
  useLayoutEffect(() => {
    const el = listRef.current
    if (!el) return
    if (keepOffset.current !== null) {
      el.scrollTop = el.scrollHeight - keepOffset.current
      keepOffset.current = null
    } else if (atBottomRef.current) scrollToBottom()
  }, [rows, peerTyping, history.isPending, scrollToBottom])

  function onScroll() {
    const el = listRef.current
    if (!el) return
    const near = el.scrollHeight - el.scrollTop - el.clientHeight < 80
    // Chỉ rời đáy khi người dùng thật sự cuộn LÊN — ảnh tải xong làm nội dung cao thêm không tính
    const v = near || (atBottomRef.current && el.scrollTop >= lastTop.current)
    lastTop.current = el.scrollTop
    atBottomRef.current = v
    setAtBottom(v)
  }

  const stickToBottom = () => {
    if (atBottomRef.current) scrollToBottom()
  }

  async function loadOlder() {
    const oldest = messages[0]?.message_id
    if (!oldest || loadingOlder) return
    setLoadingOlder(true)
    try {
      const page = await convApi.messages(conversationId, history.data?.pagination?.after ?? oldest, PAGE_SIZE)
      const el = listRef.current
      keepOffset.current = el ? el.scrollHeight - el.scrollTop : null
      qc.setQueryData<MessageList>(queryKey, (old) =>
        old ? { ...old, pagination: page.pagination, messages: mergeMessages(page.messages ?? [], old.messages ?? []) } : old,
      )
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Không tải được tin cũ', 'error')
    } finally {
      setLoadingOlder(false)
    }
  }

  // Tắt chấm chưa đọc ngay khi tin đã hiện trên màn hình
  useEffect(() => {
    if (lastId) markConversationRead(qc, conversationId, lastId)
  }, [lastId, conversationId, qc])

  // Báo máy chủ đã đọc tới tin cuối (cả khi socket nối xong sau lịch sử)
  useEffect(() => {
    const c = clientRef.current
    // Rớt mạng thì tín hiệu trước có thể đã mất: nối lại xong gửi lại
    if (!connected) lastRead.current = 0
    if (!connected || !c?.connected || !lastId || lastRead.current === lastId) return
    try {
      chatRead(c, conversationId, lastId)
      lastRead.current = lastId
    } catch {
      // rớt socket — lần nối sau gửi lại
    }
  }, [connected, lastId, conversationId, qc])

  // Ô nhập tự giãn tối đa ~5 dòng
  useLayoutEffect(() => {
    const el = inputRef.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.min(el.scrollHeight, 120)}px`
  }, [text])

  const conversations = useConversations()
  const conv = conversations.data?.pages.flatMap((p) => p.items).find((c) => c.conversation_id === conversationId)
  const isGroup = (conv?.type ?? history.data?.conversation_type) === 'GROUP'
  const peer = messages.find((m) => m.sender_id && m.sender_id !== myId)
  const title = conv?.display_name || (!isGroup && peer?.sender_name) || 'Trò chuyện'
  const avatar = conv?.display_avatar_url || (!isGroup ? peer?.avatar_url : undefined)

  const frame = isGroup ? undefined : peer?.frame_url

  const afterLeave = () => {
    qc.invalidateQueries({ queryKey: ['conversations'] })
    if (onClose) onClose()
    else navigate('/messages')
  }
  const onError = (e: Error) => toast(e.message, 'error')
  const hideConv = useMutation({
    mutationFn: () => convApi.hide(conversationId),
    onSuccess: () => {
      toast('Đã ẩn cuộc trò chuyện', 'success')
      afterLeave()
    },
    onError,
  })
  const leaveConv = useMutation({
    mutationFn: () => convApi.leave(conversationId),
    onSuccess: () => {
      setAsking(null)
      toast('Đã rời nhóm', 'success')
      afterLeave()
    },
    onError,
  })
  const renameConv = useMutation({
    mutationFn: (name: string) => convApi.updateConv(conversationId, { name }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['conversations'] })
      setRenameOpen(false)
      toast('Đã đổi tên nhóm', 'success')
    },
    onError,
  })
  // Thu hồi (EVERYONE) hoặc xoá phía mình (ME)
  const delMsg = useMutation({
    mutationFn: ({ id, scope }: { id: number; scope: 'ME' | 'EVERYONE' }) => convApi.deleteMessage(id, scope),
    onSuccess: (_, { id, scope }) => {
      setAsking(null)
      if (replyTo?.message_id === id) setReplyTo(null)
      patchMessages((old) =>
        scope === 'ME'
          ? old.filter((m) => m.message_id !== id)
          : old.map((m) => (m.message_id === id ? { ...m, revoked: true } : m)),
      )
      qc.invalidateQueries({ queryKey: ['conversations'] })
    },
    onError,
  })

  function sendTyping(on: boolean) {
    const c = clientRef.current
    if (!c?.connected) return
    try {
      chatTyping(c, conversationId, on)
    } catch {
      // chỉ là tín hiệu phụ — bỏ qua
    }
  }
  function stopTyping() {
    clearTimeout(myTypingTimer.current)
    if (lastTypingSent.current) sendTyping(false)
    lastTypingSent.current = 0
  }
  function onType(v: string) {
    setText(v)
    if (!v) return stopTyping()
    // Long-poll gửi lần lượt từng gói: tín hiệu đang gõ càng thưa thì tin nhắn càng ít phải chờ
    if (Date.now() - lastTypingSent.current > 3500) {
      sendTyping(true)
      lastTypingSent.current = Date.now()
    }
    clearTimeout(myTypingTimer.current)
    myTypingTimer.current = setTimeout(stopTyping, 3000)
  }

  async function send() {
    const typed = text
    const content = applyEmotes(typed.trim()).trim()
    const sent = files
    if ((!content && sent.length === 0) || uploading || sendLock.current) return
    // Các phím Enter dồn cùng một nhịp đều thấy chữ cũ: chỉ nhận lần đầu, mở khoá ở nhịp sau
    sendLock.current = true
    setTimeout(() => (sendLock.current = false), 0)
    const client = clientRef.current
    let urls: string[] = []
    if (sent.length) {
      setUploading(true)
      try {
        // Tải xong hết mới gửi: một tệp hỏng thì chưa có gì gửi đi, chữ và tệp vẫn còn nguyên để thử lại
        urls = (await Promise.all(sent.map(uploadOne))).map((u) => u[0])
      } catch (e) {
        toast(e instanceof Error ? e.message : 'Không gửi được tệp', 'error')
        return
      } finally {
        setUploading(false)
      }
    }
    // Ảnh đi chung một tin, mỗi video/GIF/tài liệu một tin riêng vì backend chỉ có một loại cho cả tin
    const of = (kind: string) => sent.map((f, i) => ({ f, url: urls[i] })).filter((x) => chatFileKind(x.f) === kind)
    const images = of('IMAGE')
    const parts: Pick<OutboxItem, 'type' | 'content' | 'mediaUrls'>[] = [
      ...(images.length ? [{ type: 'IMAGE' as const, content: '', mediaUrls: images.map((x) => x.url) }] : []),
      ...of('VIDEO').map((x) => ({ type: 'VIDEO' as const, content: '', mediaUrls: [x.url] })),
      ...of('GIF').map((x) => ({ type: 'GIF' as const, content: '', mediaUrls: [x.url] })),
    ]
    if (content) {
      if (parts.length) parts[0].content = content
      else parts.push({ type: 'TEXT', content, mediaUrls: [] })
    }
    parts.push(...of('DOCUMENT').map((x) => ({ type: 'TEXT' as const, content: docMessage(x.f.name, x.url), mediaUrls: [] })))
    parts.forEach((part, i) =>
      useChatOutbox.getState().add({
        ...part,
        localId: crypto.randomUUID(),
        userId: myId,
        conversationId,
        replyTo:
          i === 0 && replyTo
            ? {
                message_id: replyTo.message_id,
                sender_id: replyTo.sender_id ?? 0,
                sender_name: replyTo.sender_name,
                content_preview: messageSummary(replyTo),
              }
            : null,
        createdAt: new Date().toISOString(),
        afterId: lastId,
        status: 'queued',
        sentAt: 0,
      }),
    )
    // Chữ gõ thêm hoặc tệp chọn thêm trong lúc đang tải lên là của tin sau, không được xoá
    setText((t) => (t === typed ? '' : t))
    updateFiles(filesRef.current.filter((f) => !sent.includes(f)))
    setReplyTo(null)
    // Không gửi "ngừng gõ": nó sẽ chiếm lượt trước tin nhắn, còn bên nhận tự tắt khi tin tới
    clearTimeout(myTypingTimer.current)
    lastTypingSent.current = 0
    atBottomRef.current = true
    setAtBottom(true)
    flush(client)
    inputRef.current?.focus()
  }

  function retry(it: OutboxItem) {
    useChatOutbox.getState().patch(it.localId, { status: 'queued' })
    flush()
  }

  function addFiles(list: FileList | File[]) {
    const good: File[] = []
    for (const f of [...list]) {
      const msg = validateChatFile(f)
      if (msg) toast(msg, 'error')
      else good.push(withType(f))
    }
    const room = MAX_CHAT_FILES - filesRef.current.length
    if (good.length > room) toast(`Mỗi lần gửi tối đa ${MAX_CHAT_FILES} tệp.`, 'error')
    if (good.length) updateFiles([...filesRef.current, ...good.slice(0, Math.max(0, room))])
    inputRef.current?.focus()
  }

  const menuItem = (icon: ReactNode, label: string, run: () => void, danger = false) => (
    <button
      type="button"
      className={`dropdown-item w-full !text-sm ${danger ? 'text-danger' : ''}`}
      onClick={() => {
        setConvMenu(false)
        setMenuFor(null)
        run()
      }}
    >
      {icon}
      {label}
    </button>
  )

  const online = usePresence(conv ? [conv] : [])
  const subtitle = peerTyping
    ? 'Đang soạn tin...'
    : !connected
      ? 'Đang kết nối...'
      : isGroup
        ? `Nhóm${conv ? ` · ${conv.member_count} thành viên` : ''}`
        : online.has(conversationId)
          ? 'Đang hoạt động'
          : 'Trò chuyện trực tiếp'
  const canSend = !uploading && (!!text.trim() || files.length > 0)
  const lastOwnIdx = rows.reduce((acc, m, i) => (m.sender_id === myId && !m.revoked ? i : acc), -1)

  return (
    <div
      className="relative flex flex-col h-full min-h-0 bg-surface"
      onDragOver={(e) => {
        if (![...e.dataTransfer.types].includes('Files')) return
        e.preventDefault()
        setDragging(true)
      }}
      onDragLeave={(e) => !e.currentTarget.contains(e.relatedTarget as Node | null) && setDragging(false)}
      onDrop={(e) => {
        setDragging(false)
        if (!e.dataTransfer.files.length) return
        e.preventDefault()
        addFiles(e.dataTransfer.files)
      }}
    >
      {dragging && (
        <div className="absolute inset-2 z-30 rounded-lg border-2 border-dashed border-primary bg-surface/90 flex items-center justify-center font-semibold text-primary pointer-events-none">
          Thả tệp vào đây để gửi
        </div>
      )}
      <header className={`border-b border-border flex items-center gap-2 shrink-0 ${dock ? 'px-2 py-1.5' : 'px-3 sm:px-4 py-2.5'}`}>
        {!dock && (
          <div className="lg:hidden -ml-1">
            <IconBtn label="Quay lại danh sách" onClick={() => navigate('/messages')}>
              <ArrowLeft size={20} />
            </IconBtn>
          </div>
        )}
        <Avatar src={avatar} frame={frame} name={title} size={dock ? 34 : 40} />
        <div className="flex-1 min-w-0 leading-tight">
          <div className="font-semibold truncate">{title}</div>
          <div className={`text-xs truncate ${peerTyping ? 'text-primary' : 'text-textMuted'}`} aria-live="polite">{subtitle}</div>
        </div>
        {!dock && (
          <div className="hidden lg:block">
            <IconBtn
              label="Mở cửa sổ chat nổi"
              onClick={() => {
                openDock(conversationId)
                navigate('/')
              }}
            >
              <PictureInPicture2 size={18} />
            </IconBtn>
          </div>
        )}
        <div className="relative">
          <IconBtn label="Tuỳ chọn hội thoại" onClick={() => setConvMenu((v) => !v)}>
            <MoreHorizontal size={18} />
          </IconBtn>
          {convMenu && (
            <>
              <div className="fixed inset-0 z-10" onClick={() => setConvMenu(false)} />
              <div className="dropdown absolute right-0 top-full mt-1 z-20 !p-1 w-52">
                {isGroup && menuItem(<Users size={15} />, 'Thành viên nhóm', () => setMembersOpen(true))}
                {isGroup &&
                  menuItem(<Pencil size={15} />, 'Đổi tên nhóm', () => {
                    setNewName(conv?.display_name ?? '')
                    setRenameOpen(true)
                  })}
                {menuItem(<EyeOff size={15} />, 'Ẩn vào kho bí mật', () => hideConv.mutate())}
                {isGroup && menuItem(<LogOut size={15} />, 'Rời nhóm', () => { leaveConv.reset(); setAsking('leave') }, true)}
              </div>
            </>
          )}
        </div>
        {onExpand && <IconBtn label="Mở toàn trang" onClick={onExpand}><Maximize2 size={16} /></IconBtn>}
        {onMinimize && <IconBtn label="Thu nhỏ" onClick={onMinimize}><Minus size={18} /></IconBtn>}
        {onClose && <IconBtn label="Đóng chat" onClick={onClose}><X size={18} /></IconBtn>}
      </header>

      <div className="relative flex-1 min-h-0">
        <div ref={listRef} onScroll={onScroll} onLoadCapture={stickToBottom} onLoadedMetadataCapture={stickToBottom} className={`h-full overflow-y-auto overflow-x-hidden fb-scroll py-3 ${dock ? 'px-2' : 'px-3 sm:px-5'}`}>
          {history.isPending && <Spinner label="Đang tải tin nhắn..." />}
          {history.isError && <ErrorBox error={history.error} onRetry={() => history.refetch()} />}
          {history.data?.pagination?.has_next && (
            <div className="flex justify-center pb-2">
              <button className="btn-ghost !text-xs !py-1.5 !rounded-full" disabled={loadingOlder} onClick={loadOlder}>
                {loadingOlder ? 'Đang tải...' : 'Xem tin nhắn cũ hơn'}
              </button>
            </div>
          )}
          {history.isSuccess && rows.length === 0 && (
            <div className="h-full flex flex-col items-center justify-center gap-2 text-center px-6">
              <Avatar src={avatar} frame={frame} name={title} size={dock ? 56 : 72} />
              <div className="font-semibold">{title}</div>
              <p className="text-sm text-textMuted">Chưa có tin nhắn. Gửi lời chào để bắt đầu.</p>
            </div>
          )}

          {rows.map((m, i) => {
            const mine = m.sender_id === myId
            const prev = rows[i - 1]
            const next = rows[i + 1]
            const near = (a?: Row, b?: Row) =>
              !!a && !!b && a.sender_id === b.sender_id && !a.revoked && !b.revoked &&
              Math.abs(+new Date(b.created_at) - +new Date(a.created_at)) < GROUP_GAP &&
              new Date(a.created_at).toDateString() === new Date(b.created_at).toDateString()
            const prevSame = near(prev, m)
            const nextSame = near(m, next)
            const newDay = !prev || new Date(prev.created_at).toDateString() !== new Date(m.created_at).toDateString()
            const corner = mine
              ? `${prevSame ? 'rounded-tr-md' : ''} ${nextSame ? 'rounded-br-md' : ''}`
              : `${prevSame ? 'rounded-tl-md' : ''} ${nextSame ? 'rounded-bl-md' : ''}`
            const menuUp = i > 2 && i >= rows.length - 3
            const reply = m.reply_to_message
            const doc = parseDocMessage(m.content)

            const day = newDay && (
              <div className="text-center text-xs font-medium text-textMuted py-3 first-letter:uppercase">{dayLabel(m.created_at)}</div>
            )
            // Thông báo hệ thống (thêm/rời nhóm...): dòng giữa khung, không phải tin của ai
            if (m.message_type === 'SYSTEM') {
              return (
                <div key={m.message_id}>
                  {day}
                  <div className="text-center text-xs text-textMuted px-6 py-2">{m.content}</div>
                </div>
              )
            }

            return (
              <div key={m.local?.localId ?? m.message_id}>
                {day}
                <div className={`flex gap-2 group items-end ${mine ? 'justify-end' : ''} ${prevSame ? 'mt-0.5' : 'mt-3'}`}>
                  {!mine && (nextSame ? <span className="w-7 shrink-0" /> : <Avatar src={m.avatar_url} frame={m.frame_url} name={m.sender_name} size={28} />)}
                  <div className={`flex flex-col min-w-0 max-w-[75%] ${dock ? '' : 'lg:max-w-[60%]'} ${mine ? 'items-end' : 'items-start'}`}>
                    {isGroup && !mine && !prevSame && (
                      <span className="text-xs text-textMuted px-3 mb-0.5">{m.sender_name}</span>
                    )}
                    {m.revoked ? (
                      <div className="rounded-[18px] border border-border px-3 py-1.5 text-sm italic text-textMuted">Tin nhắn đã được thu hồi</div>
                    ) : (
                      <>
                        {reply && (
                          <div className="max-w-full rounded-2xl bg-hoverBg text-textMuted text-xs px-3 pt-1.5 pb-3 -mb-2">
                            <div className="font-semibold truncate">{reply.sender_id === myId ? 'Bạn' : reply.sender_name}</div>
                            <div className="truncate">{messageSummary({ content: reply.content_preview })}</div>
                          </div>
                        )}
                        {doc && (
                          <div className={`max-w-full ${m.local ? 'opacity-70' : ''}`}>
                            <DocCard name={doc.name} url={doc.url} note={`Bấm để mở · ${doc.host}`} />
                          </div>
                        )}
                        {m.content && !doc && (
                          <div
                            className={`${mine ? 'bubble-out' : 'bubble-in'} ${corner} relative max-w-full px-3 py-2 leading-snug whitespace-pre-wrap [overflow-wrap:anywhere] ${
                              m.local && m.local.status !== 'sending' ? 'opacity-70' : ''
                            }`}
                            title={time(m.created_at)}
                          >
                            <RichText text={m.content} linkClass={mine ? 'underline' : 'text-primary underline'} />
                          </div>
                        )}
                        {(m.media_urls ?? []).map((media, k) => (
                          <div key={k} className={`relative ${m.content || k ? 'mt-1' : ''} ${m.local ? 'opacity-70' : ''}`}>
                            <MessageMedia media={media} onOpen={setLightbox} />
                          </div>
                        ))}
                      </>
                    )}
                    {m.local?.status === 'failed' ? (
                      <div className="flex items-center gap-2 text-xs text-danger mt-1">
                        <AlertCircle size={13} /> Chưa gửi được
                        <button className="font-semibold underline" onClick={() => retry(m.local!)}>Gửi lại</button>
                        <button className="underline" onClick={() => useChatOutbox.getState().remove(m.local!.localId)}>Xoá</button>
                      </div>
                    ) : (
                      (!nextSame || i === lastOwnIdx) && (
                        <div className="text-[11px] text-textMuted mt-0.5 px-1">
                          {m.local
                            ? m.local.status === 'queued' ? 'Đang chờ kết nối...' : 'Đang gửi...'
                            : `${time(m.created_at)}${m.edited ? ' · Đã sửa' : ''}${i === lastOwnIdx ? ' · Đã gửi' : ''}`}
                        </div>
                      )
                    )}
                  </div>
                  {!m.local && !m.revoked && (
                    <div className={`relative self-center shrink-0 ${mine ? '-order-1' : ''}`}>
                      <button
                        className={`w-8 h-8 rounded-full text-textMuted hover:bg-hoverBg flex items-center justify-center transition-opacity focus-visible:opacity-100 group-hover:opacity-100 focus-visible:opacity-100 [@media(hover:none)]:opacity-100 ${
                          menuFor === m.message_id ? '' : 'lg:opacity-0'
                        }`}
                        onClick={() => setMenuFor(menuFor === m.message_id ? null : m.message_id)}
                        aria-label="Tuỳ chọn tin nhắn"
                      >
                        <MoreHorizontal size={16} />
                      </button>
                      {menuFor === m.message_id && (
                        <>
                          <div className="fixed inset-0 z-10" onClick={() => setMenuFor(null)} />
                          <div className={`dropdown absolute z-20 !p-1 w-40 ${mine ? 'right-0' : dock ? '-right-2' : 'right-0 sm:right-auto sm:left-0'} ${menuUp ? 'bottom-full' : 'top-full'}`}>
                            {menuItem(<CornerUpLeft size={15} />, 'Trả lời', () => {
                              setReplyTo(m)
                              inputRef.current?.focus()
                            })}
                            {mine && menuItem(<Undo2 size={15} />, 'Thu hồi', () => { delMsg.reset(); setAsking({ id: m.message_id, scope: 'EVERYONE' }) })}
                            {menuItem(<Trash2 size={15} />, 'Xoá với tôi', () => { delMsg.reset(); setAsking({ id: m.message_id, scope: 'ME' }) }, true)}
                          </div>
                        </>
                      )}
                    </div>
                  )}
                </div>
              </div>
            )
          })}

          {peerTyping && (
            <div className="flex gap-2 items-end mt-3">
              {!isGroup && <Avatar src={avatar} frame={frame} name={title} size={28} />}
              <div className="bubble-in px-3.5 py-3 flex items-center gap-1" aria-label="Đang soạn tin">
                <span className="typing-dot" />
                <span className="typing-dot" />
                <span className="typing-dot" />
              </div>
            </div>
          )}
        </div>
        {!atBottom && (
          <button
            className="absolute bottom-3 left-1/2 -translate-x-1/2 w-9 h-9 rounded-full bg-surface border border-border text-primary shadow-md flex items-center justify-center hover:bg-hoverBg"
            aria-label="Xuống tin mới nhất"
            onClick={() => scrollToBottom(true)}
          >
            <ArrowDown size={18} />
          </button>
        )}
      </div>

      <footer className={`border-t border-border shrink-0 ${dock ? 'p-2' : 'px-3 py-2.5 sm:px-4'}`}>
        {replyTo && (
          <div className="flex items-center gap-2 pb-2 text-sm">
            <CornerUpLeft size={16} className="shrink-0 text-primary" />
            <div className="flex-1 min-w-0 leading-tight">
              <div className="font-semibold text-xs truncate">
                Đang trả lời {replyTo.sender_id === myId ? 'chính bạn' : replyTo.sender_name}
              </div>
              <div className="truncate text-xs text-textMuted">{messageSummary(replyTo)}</div>
            </div>
            <IconBtn label="Huỷ trả lời" onClick={() => setReplyTo(null)}><X size={16} /></IconBtn>
          </div>
        )}
        {files.length > 0 && (
          <div className="flex flex-wrap gap-3 pb-2 pt-1">
            {files.map((f, i) => {
              const kind = chatFileKind(f)
              return (
                <div key={i} className={`relative ${uploading ? 'opacity-50' : ''}`}>
                  {kind === 'DOCUMENT' ? (
                    <div className="h-16 max-w-[200px] rounded-lg border border-border bg-secondaryBtn px-3 flex items-center gap-2 text-sm">
                      <FileText size={18} className="shrink-0 text-primary" />
                      <span className="line-clamp-2 [overflow-wrap:anywhere] leading-tight">{f.name}</span>
                    </div>
                  ) : kind === 'VIDEO' ? (
                    <video src={previewUrl(f)} muted className="h-16 rounded-lg border border-border bg-black" aria-label={f.name} />
                  ) : (
                    <img src={previewUrl(f)} alt={f.name} className="h-16 min-w-10 rounded-lg border border-border object-cover" />
                  )}
                  <button
                    className="absolute -top-2 -right-2 w-6 h-6 rounded-full bg-surface border border-border text-text flex items-center justify-center"
                    onClick={() => updateFiles(files.filter((x) => x !== f))}
                    disabled={uploading}
                    aria-label={`Bỏ ${f.name}`}
                  >
                    <X size={13} />
                  </button>
                </div>
              )
            })}
            {uploading && <span className="self-center text-xs text-textMuted" role="status">Đang tải lên...</span>}
          </div>
        )}
        <div className="flex items-end gap-1">
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept={CHAT_ACCEPT}
            aria-label="Chọn tệp để gửi"
            className="hidden"
            onChange={(e) => {
              if (e.target.files?.length) addFiles(e.target.files)
              e.target.value = ''
            }}
          />
          <IconBtn label="Gửi ảnh, video hoặc tệp" onClick={() => fileInputRef.current?.click()}><Paperclip size={20} /></IconBtn>
          <div className="flex-1 min-w-0 flex items-end rounded-[20px] bg-secondaryBtn focus-within:ring-1 focus-within:ring-primary">
            <textarea
              ref={inputRef}
              rows={1}
              className="flex-1 min-w-0 bg-transparent pl-3.5 py-2 text-[15px] leading-5 outline-none focus-visible:!ring-0 focus-visible:!ring-offset-0 placeholder:text-textMuted fb-scroll"
              placeholder="Nhập tin nhắn..."
              aria-label="Nhập tin nhắn"
              value={text}
              onChange={(e) => onType(e.target.value)}
              onPaste={(e) => {
                // Chép từ Word/Excel có kèm cả ảnh chụp lẫn chữ: khi đó người dùng muốn dán chữ
                if (e.clipboardData.files.length && !e.clipboardData.getData('text/plain')) {
                  e.preventDefault()
                  addFiles(e.clipboardData.files)
                }
              }}
              onKeyDown={(e) => {
                // isComposing: Enter đang chốt bộ gõ tiếng Việt, không phải gửi
                if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault()
                  void send()
                }
              }}
            />
            <EmoteButton
              align="right"
              className="w-9 h-9 rounded-full text-primary flex items-center justify-center"
              onPick={(emoji) => {
                setText((t) => insertAtCursor(inputRef.current, t, emoji))
                inputRef.current?.focus()
              }}
            />
          </div>
          <button
            className="w-9 h-9 rounded-full bg-sent text-white flex items-center justify-center shrink-0 hover:bg-sentHover transition-colors duration-150 disabled:bg-transparent disabled:text-textMuted"
            onClick={() => void send()}
            disabled={!canSend}
            aria-label="Gửi"
            title="Gửi (Enter)"
          >
            <SendHorizontal size={18} />
          </button>
        </div>
      </footer>

      <ChatMembersModal cid={conversationId} open={membersOpen} onClose={() => setMembersOpen(false)} />
      <Modal open={renameOpen} onClose={() => setRenameOpen(false)} title="Đổi tên nhóm">
        <input
          className="input" autoFocus maxLength={80} aria-label="Tên nhóm mới"
          value={newName} onChange={(e) => setNewName(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && newName.trim() && renameConv.mutate(newName.trim())}
        />
        <div className="flex gap-2 justify-end">
          <button className="btn-ghost" onClick={() => setRenameOpen(false)}>Huỷ</button>
          <button className="btn-primary" disabled={!newName.trim() || renameConv.isPending} onClick={() => renameConv.mutate(newName.trim())}>
            {renameConv.isPending ? 'Đang lưu...' : 'Lưu'}
          </button>
        </div>
      </Modal>
      {asking && (
        <ConfirmModal
          title={asking === 'leave' ? 'Rời nhóm?' : asking.scope === 'EVERYONE' ? 'Thu hồi tin nhắn?' : 'Xoá tin nhắn với tôi?'}
          confirmLabel={asking === 'leave' ? 'Rời nhóm' : asking.scope === 'EVERYONE' ? 'Thu hồi' : 'Xoá'}
          pending={leaveConv.isPending || delMsg.isPending}
          onConfirm={() => (asking === 'leave' ? leaveConv.mutate() : delMsg.mutate(asking))}
          onClose={() => setAsking(null)}
        >
          <p className="text-textMuted">
            {asking === 'leave'
              ? 'Bạn sẽ không nhận được tin nhắn mới của nhóm. Muốn vào lại phải có người thêm hoặc mời.'
              : asking.scope === 'EVERYONE'
                ? 'Mọi người trong đoạn chat sẽ không đọc được tin này nữa.'
                : 'Tin chỉ biến mất ở phía bạn, người khác vẫn thấy.'}
          </p>
        </ConfirmModal>
      )}
      {lightbox && <Lightbox images={[lightbox]} index={0} onClose={() => setLightbox(null)} onNavigate={() => {}} />}
    </div>
  )
}
