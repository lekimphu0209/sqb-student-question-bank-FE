import { useNavigate } from 'react-router-dom'
import { ChevronUp, X } from 'lucide-react'
import { useConversations } from '@/lib/conversations'
import { useChatDock } from '@/store/chatDock'
import { Avatar } from './ui'
import ChatThread from './ChatThread'

function MinimizedBar({ convId, onOpen, onClose }: { convId: number; onOpen: () => void; onClose: () => void }) {
  const q = useConversations()
  const conv = q.data?.pages.flatMap((p) => p.items).find((c) => c.conversation_id === convId)
  return (
    <div className="h-12 px-2 flex items-center gap-1">
      <button className="flex-1 min-w-0 h-full flex items-center gap-2 text-left" onClick={onOpen} aria-label="Mở rộng chat">
        <Avatar src={conv?.display_avatar_url} name={conv?.display_name ?? '?'} size={30} />
        <span className="flex-1 truncate text-sm font-semibold">{conv?.display_name || 'Trò chuyện'}</span>
        {!!conv?.unread_count && <span className="w-2.5 h-2.5 rounded-full bg-primary shrink-0" />}
        <ChevronUp size={18} className="text-textMuted shrink-0" />
      </button>
      <button
        className="w-8 h-8 rounded-full text-textMuted hover:bg-hoverBg flex items-center justify-center"
        onClick={onClose}
        aria-label="Đóng chat"
      >
        <X size={16} />
      </button>
    </div>
  )
}

// Cửa sổ chat nổi góc phải dưới kiểu Messenger
export default function ChatDock() {
  const { convId, minimized, close, toggleMin } = useChatDock()
  const navigate = useNavigate()
  if (convId === null) return null

  return (
    <div className="fixed bottom-14 lg:bottom-0 right-2 sm:right-4 z-[45] w-[min(340px,calc(100vw-16px))] bg-surface rounded-t-xl shadow-[0_12px_28px_rgba(0,0,0,0.35)] border border-border border-b-0">
      {minimized ? (
        <MinimizedBar convId={convId} onOpen={toggleMin} onClose={close} />
      ) : (
        <div className="h-[min(480px,calc(100dvh-130px))] overflow-hidden rounded-t-xl">
          <ChatThread
            key={convId}
            variant="dock"
            conversationId={convId}
            onClose={close}
            onMinimize={toggleMin}
            onExpand={() => {
              close()
              navigate(`/messages/${convId}`)
            }}
          />
        </div>
      )}
    </div>
  )
}
