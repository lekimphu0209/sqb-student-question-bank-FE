import { useEffect, useState } from 'react'
import { useParams, useSearchParams } from 'react-router-dom'
import { useMutation } from '@tanstack/react-query'
import { convApi } from '@/api/endpoints'
import { ErrorBox, Spinner } from '@/components/ui'
import ChatThread from '@/components/ChatThread'

// Backend bug (probe live 2026-12-27): POST /conversations/direct trả 500 thay vì trả
// conversation cũ khi direct conv với user đó ĐÃ tồn tại. Fallback: quét danh sách conv
// direct rồi kiểm members để tìm conv hiện có với target user.
async function findExistingDirect(targetUserId: number): Promise<number | null> {
  try {
    const list = await convApi.list(null, 50)
    const items = list.items ?? []
    const directs = items.filter((c) => c.type === 'DIRECT')
    const checks = await Promise.all(
      directs.map(async (c) => {
        try {
          const mems = await convApi.members(c.conversation_id)
          const arr = (mems as { items?: { user_id: number }[] }).items ?? (mems as unknown as { user_id: number }[])
          return { id: c.conversation_id, has: (arr as { user_id: number }[]).some((m) => m.user_id === targetUserId) }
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

// Route /messages/:id — wrapper mỏng xử lý 'new?to=' rồi nhúng ChatThread
export default function ChatPage() {
  const { id } = useParams()
  const [params] = useSearchParams()
  const [fallbackId, setFallbackId] = useState<number | null>(null)
  const [fallbackDone, setFallbackDone] = useState(false)

  // Hỗ trợ /messages/new?to=<userId>: tạo (hoặc lấy) conversation direct rồi vào chat
  const targetUserId = params.get('to')
  const direct = useMutation({
    mutationFn: (uid: number) => convApi.createDirect(uid),
  })

  const conversationId = id === 'new' ? (direct.data?.conversation_id ?? fallbackId ?? undefined) : Number(id)

  useEffect(() => {
    if (id === 'new' && targetUserId && direct.isIdle) direct.mutate(Number(targetUserId))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, targetUserId])

  // Khi tạo direct lỗi (500 duplicate) — thử tìm conv hiện có trước khi báo lỗi
  useEffect(() => {
    if (id === 'new' && direct.isError && targetUserId && !fallbackDone) {
      setFallbackDone(true)
      findExistingDirect(Number(targetUserId)).then((found) => {
        if (found) setFallbackId(found)
      })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [direct.isError, id, targetUserId])

  if (id === 'new' && direct.isPending) return <Spinner label="Đang tạo cuộc trò chuyện..." />
  if (id === 'new' && direct.isError && !fallbackDone) return <Spinner label="Đang mở cuộc trò chuyện..." />
  if (id === 'new' && direct.isError && fallbackDone && !fallbackId) return <ErrorBox error={direct.error} />
  if (!conversationId) return <ErrorBox error={new Error('Thiếu conversation_id')} />

  return (
    <div className="card !p-0 flex flex-col h-[calc(100vh-180px)] min-h-[400px]">
      <ChatThread conversationId={conversationId} />
    </div>
  )
}