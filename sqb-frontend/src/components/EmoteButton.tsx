import { useEffect, useRef, useState } from 'react'
import { Smile } from 'lucide-react'
import { EMOTES } from '@/lib/emote'

const PANEL_WIDTH = 256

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
      setSide(align === 'left' ? (fitsRight || !fitsLeft ? 'left' : 'right') : fitsLeft || !fitsRight ? 'right' : 'left')
    }
    setOpen(!open)
  }

  return (
    <div ref={ref} className="relative">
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
        <div className={`absolute bottom-full mb-1 ${side === 'right' ? 'right-0' : 'left-0'} z-20 card !p-2 w-64 grid grid-cols-8 gap-0.5 shadow-lg`}>
          {EMOTES.map((e) => (
            <button
              key={e.code}
              type="button"
              title={e.code}
              className="text-lg rounded hover:bg-hoverBg p-1"
              onClick={() => {
                onPick(e.emoji)
                setOpen(false)
              }}
            >
              {e.emoji}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
