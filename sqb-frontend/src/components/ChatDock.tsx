import { useNavigate } from 'react-router-dom'
import { Expand, X } from 'lucide-react'
import { useChatDock } from '@/store/chatDock'
import ChatThread from './ChatThread'

// Cửa sổ chat nổi 330x455px góc phải dưới kiểu Messenger
export default function ChatDock() {
  const { convId, minimized, close, toggleMin } = useChatDock()
  const navigate = useNavigate()

  if (convId === null) return null

  return (
    <div
      className={`fixed bottom-0 right-4 z-[45] w-[330px] bg-surface rounded-t-xl shadow-[0_12px_28px_rgba(0,0,0,0.35)] border border-border border-b-0 overflow-hidden animate-modal-pop ${
        minimized ? 'h-11' : 'h-[455px]'
      }`}
    >
      {minimized ? (
        <button
          className="w-full h-full px-3 flex items-center justify-between text-sm font-semibold"
          onClick={toggleMin}
          aria-label="Mở rộng chat"
        >
          <span className="truncate">Trò chuyện</span>
          <div className="flex items-center gap-1">
            <Expand size={14} />
            <X
              size={15}
              onClick={(e) => {
                e.stopPropagation()
                close()
              }}
            />
          </div>
        </button>
      ) : (
        <div className="h-full flex flex-col">
          <button
            className="absolute top-[7px] right-[88px] z-10 w-8 h-8 rounded-full text-textMuted hover:bg-hoverBg flex items-center justify-center"
            title="Thu nhỏ"
            onClick={toggleMin}
            aria-label="Thu nhỏ"
          >
            <Expand size={14} />
          </button>
          <div className="flex-1 min-h-0">
            <ChatThread
              conversationId={convId}
              compact
              onClose={close}
              onExpand={() => {
                close()
                navigate(`/messages/${convId}`)
              }}
            />
          </div>
        </div>
      )}
    </div>
  )
}
