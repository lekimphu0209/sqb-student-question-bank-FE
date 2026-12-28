import { useEffect, useRef, useState } from 'react'
import { Smile } from 'lucide-react'
import { EMOJI_GROUPS, EMOTES, recentEmojis, rememberEmoji } from '@/lib/emote'

const PANEL_WIDTH = 256
const PANEL_HEIGHT = 260
const CODES = new Map(EMOTES.map((e) => [e.emoji, e.code]))

// Nút 😊 mở popover chọn emote; gọi onPick(emoji) — caller chèn vào vị trí con trỏ.
export default function EmoteButton({
  onPick,
  align = 'left',
  className = 'btn-ghost px-2',
}: {
  onPick: (emoji: string) => void
  align?: 'left' | 'right'
  className?: string
}) {
  const [open, setOpen] = useState(false)
  const [side, setSide] = useState(align)
  const [below, setBelow] = useState(false)
  const [recent, setRecent] = useState<string[]>([])
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const onClick = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', onClick)
    return () => document.removeEventListener('mousedown', onClick)
  }, [open])

  function toggle() {
    // Bảng rộng 256px: mở về phía còn chỗ trong khung, nếu không sẽ bị cột bên che hoặc tràn màn hình
    const el = ref.current
    if (el && !open) {
      const btn = el.getBoundingClientRect()
      const box = el.closest('[role="dialog"], main')?.getBoundingClientRect()
      const fitsRight = btn.left + PANEL_WIDTH <= Math.min(box?.right ?? Infinity, window.innerWidth)
      const fitsLeft = btn.right - PANEL_WIDTH >= Math.max(box?.left ?? 0, 0)
      // Mở lên trên; chỉ mở xuống khi phía trên bị che và phía dưới rộng hơn
      const top = Math.max(box?.top ?? 0, el.closest('[role="dialog"]') ? 0 : 56)
      const above = btn.top - top
      const under = window.innerHeight - btn.bottom
      setBelow(above < PANEL_HEIGHT && under > above)
      setRecent(recentEmojis())
      setSide(align === 'left' ? (fitsRight || !fitsLeft ? 'left' : 'right') : fitsLeft || !fitsRight ? 'right' : 'left')
    }
    setOpen(!open)
  }

  const section = (name: string, items: string[], isRecent = false) => (
    <div key={name} className="mb-1.5">
      <div className="text-xs font-semibold text-textMuted px-1 py-0.5">{name}</div>
      <div className="grid grid-cols-8 gap-0.5">
        {items.map((emoji) => (
          <button
            key={emoji}
            type="button"
            title={isRecent ? undefined : CODES.get(emoji)}
            aria-label={emoji}
            className="text-lg leading-none h-7 rounded hover:bg-hoverBg flex items-center justify-center"
            onClick={() => {
              rememberEmoji(emoji)
              onPick(emoji)
              setOpen(false)
            }}
          >
            {emoji}
          </button>
        ))}
      </div>
    </div>
  )

  return (
    <div
      ref={ref}
      className="relative"
      onKeyDown={(e) => {
        if (e.key !== 'Escape' || !open) return
        e.stopPropagation() // chỉ đóng bảng icon, không đóng luôn hộp thoại
        setOpen(false)
      }}
    >
      <button
        type="button"
        className={className}
        aria-label="Chèn biểu cảm"
        title="Chèn biểu cảm (hoặc gõ :code:, :) ...)"
        onClick={toggle}
      >
        <Smile size={20} />
      </button>
      {open && (
        <div
          role="group"
          aria-label="Bảng biểu cảm"
          className={`absolute ${below ? 'top-full mt-1' : 'bottom-full mb-1'} ${side === 'right' ? 'right-0' : 'left-0'} z-20 card !p-2 w-64 max-h-[260px] overflow-y-auto overscroll-contain fb-scroll shadow-lg text-left`}
        >
          {recent.length > 0 && section('Dùng gần đây', recent, true)}
          {EMOJI_GROUPS.map((g) => section(g.name, g.items))}
        </div>
      )}
    </div>
  )
}
