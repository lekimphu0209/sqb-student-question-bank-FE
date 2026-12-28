import { useRef } from 'react'

// Bấm đúp hoặc nhấn Enter liên tiếp nhanh hơn một lần vẽ lại thì isPending chưa kịp khoá nút.
// Các lần gọi trong lúc lần trước chưa xong dùng chung kết quả, nên máy chủ chỉ nhận một yêu cầu.
export function useSingleFlight<T>(fn: () => Promise<T>): () => Promise<T> {
  const running = useRef<Promise<T> | null>(null)
  return () =>
    (running.current ??= fn().finally(() => {
      running.current = null
    }))
}
