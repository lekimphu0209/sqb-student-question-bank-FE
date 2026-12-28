import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import { ThumbsUp } from 'lucide-react'
import { REACTIONS, type Reaction } from '@/lib/reactions'

const HOLD = 400

// Bấm nhanh: thích, hoặc gỡ cảm xúc đang có. Rê chuột, giữ tay hoặc phím mũi tên lên: chọn loại cảm xúc.
export default function ReactionButton({
  mine, onReact, pending, size = 18, wrapClass = '', className = '', idleClass = 'text-textMuted', ariaLabel, children,
}: {
  mine: Reaction | null
  onReact: (type: Reaction) => void
  pending: boolean
  size?: number
  wrapClass?: string
  className?: string
  idleClass?: string
  ariaLabel?: string
  children?: ReactNode // chữ thay cho tên cảm xúc
}) {
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const main = useRef<HTMLButtonElement>(null)
  const timer = useRef<number>()
  const held = useRef(false)
  const current = REACTIONS.find((r) => r.type === mine)

  const later = (fn: () => void, ms = HOLD) => {
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(fn, ms)
  }
  const cancel = () => window.clearTimeout(timer.current)
  useEffect(() => cancel, [])
  useEffect(() => {
    if (!open) return
    const outside = (e: Event) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', outside)
    return () => document.removeEventListener('pointerdown', outside)
  }, [open])

  function pick(type: Reaction) {
    cancel()
    setOpen(false)
    main.current?.focus({ preventScroll: true })
    onReact(type)
  }
  function onKeyDown(e: KeyboardEvent) {
    if (e.key === 'Escape' && open) {
      e.stopPropagation()
      setOpen(false)
      main.current?.focus()
    }
    if (e.key === 'ArrowUp' && !open) {
      e.preventDefault()
      setOpen(true)
      requestAnimationFrame(() => box.current?.querySelector<HTMLElement>('[data-reaction]')?.focus())
    }
    if (open && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
      const all = [...(box.current?.querySelectorAll<HTMLElement>('[data-reaction]') ?? [])]
      const at = all.indexOf(document.activeElement as HTMLElement)
      e.preventDefault()
      all[(at + (e.key === 'ArrowRight' ? 1 : -1) + all.length) % all.length]?.focus()
    }
  }
  const mouse = (e: PointerEvent) => e.pointerType === 'mouse'

  return (
    <div
      ref={box}
      className={`relative ${wrapClass}`}
      onKeyDown={onKeyDown}
      onPointerEnter={(e) => mouse(e) && later(() => setOpen(true))}
      onPointerLeave={(e) => mouse(e) && later(() => setOpen(false), 300)}
    >
      {open && (
        <div className="absolute bottom-full left-0 z-20 pb-1">
          <div role="group" aria-label="Chọn cảm xúc" className="flex gap-1 rounded-full bg-surface border border-border shadow-lg px-2 py-1 animate-fade-in">
            {REACTIONS.map((r) => (
              <button
                key={r.type}
                type="button"
                data-reaction={r.type}
                title={r.label}
                aria-label={r.label}
                aria-pressed={mine === r.type}
                disabled={pending}
                className={`w-10 h-10 rounded-full text-2xl leading-none flex items-center justify-center transition-transform duration-150 hover:scale-125 focus-visible:scale-125 ${mine === r.type ? 'bg-hoverBg' : ''}`}
                onClick={() => pick(r.type)}
              >
                {r.emoji}
              </button>
            ))}
          </div>
        </div>
      )}
      <button
        ref={main}
        type="button"
        className={`${className} select-none [-webkit-touch-callout:none] touch-manipulation ${current ? current.color : idleClass}`}
        aria-label={ariaLabel}
        aria-pressed={!!mine}
        disabled={pending}
        onPointerDown={(e) => {
          held.current = false
          if (!mouse(e)) later(() => { held.current = true; setOpen(true) })
        }}
        onPointerUp={(e) => !mouse(e) && cancel()}
        onPointerCancel={cancel}
        onContextMenu={(e) => held.current && e.preventDefault()}
        onClick={() => {
          // Nhả tay sau khi giữ để mở bảng chọn không tính là bấm thích
          if (held.current) {
            held.current = false
            return
          }
          cancel()
          setOpen(false)
          onReact(mine ?? 'LIKE')
        }}
      >
        {current && current.type !== 'LIKE' ? (
          <span key={current.type} aria-hidden className="animate-like-pop leading-none" style={{ fontSize: size }}>{current.emoji}</span>
        ) : (
          <ThumbsUp size={size} key={String(!!mine)} className={mine ? 'fill-current animate-like-pop' : ''} />
        )}
        {children ?? current?.label ?? 'Thích'}
      </button>
    </div>
  )
}
