import { useEffect, useRef, useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { toast } from '@/lib/toast'

// Backend chỉ nhận đúng 3 loại này
export type Reaction = 'LIKE' | 'LOVE' | 'WOW'

export const REACTIONS: { type: Reaction; label: string; emoji: string; color: string }[] = [
  { type: 'LIKE', label: 'Thích', emoji: '👍', color: 'text-like' },
  { type: 'LOVE', label: 'Yêu thích', emoji: '❤️', color: 'text-danger' },
  { type: 'WOW', label: 'Ngạc nhiên', emoji: '😮', color: 'text-warningText' },
]

export interface ReactResult {
  my_reaction: string | null
  total_count: number
  reaction_counts?: Record<string, number>
}

export function toReaction(value: string | null | undefined, reacted = false): Reaction | null {
  return REACTIONS.find((r) => r.type === value)?.type ?? (value || reacted ? 'LIKE' : null)
}

// Cảm xúc của mình và tổng số, đổi ngay trên màn hình rồi khớp lại theo máy chủ.
// Gửi lại đúng loại đang chọn là gỡ, gửi loại khác là đổi (máy chủ tự xử lý).
export function useReaction(
  serverMine: Reaction | null,
  serverCount: number,
  send: (type: Reaction) => Promise<ReactResult>,
  onDone?: () => void,
) {
  const [mine, setMine] = useState(serverMine)
  const [count, setCount] = useState(serverCount)
  const [counts, setCounts] = useState<Record<string, number> | null>(null)

  // Nút chỉ bị khoá sau lần vẽ kế tiếp: bấm dồn trong cùng một nhịp phải chặn ngay tại đây
  const busy = useRef(false)

  const run = useMutation({
    mutationFn: send,
    onSettled: () => {
      busy.current = false
    },
    onMutate: (type) => {
      const before = { mine, count, counts }
      const next = mine === type ? null : type
      setMine(next)
      setCount(count + (next ? 1 : 0) - (mine ? 1 : 0))
      setCounts(null)
      return before
    },
    onError: (e: Error, _type, before) => {
      if (before) {
        setMine(before.mine)
        setCount(before.count)
        setCounts(before.counts)
      }
      toast(e.message, 'error')
    },
    onSuccess: (d) => {
      setMine(toReaction(d.my_reaction))
      setCount(d.total_count)
      setCounts(d.reaction_counts ?? null)
      onDone?.()
    },
  })

  // Số liệu mới từ máy chủ (tải lại, thả cảm xúc ở trang khác) thay số đang hiện, trừ khi đang gửi dở
  const pending = run.isPending
  useEffect(() => {
    if (pending) return
    setMine(serverMine)
    setCount(serverCount)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [serverMine, serverCount])

  function react(type: Reaction) {
    if (busy.current) return
    busy.current = true
    run.mutate(type)
  }

  // Danh sách bài chỉ có tổng số; biết rõ từng loại chỉ sau khi chính mình vừa thả cảm xúc
  const known = counts && Object.values(counts).reduce((a, b) => a + b, 0) === count ? counts : null
  const icons = REACTIONS.filter((r) => (known ? (known[r.type] ?? 0) > 0 : r.type === mine)).map((r) => r.emoji)
  return { mine, count, icons, pending, react }
}
