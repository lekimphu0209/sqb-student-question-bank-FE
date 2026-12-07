import { useEffect } from 'react'
import { useParams, useSearchParams } from 'react-router-dom'
import { useMutation } from '@tanstack/react-query'
import { convApi } from '@/api/endpoints'
import { ErrorBox, Spinner } from '@/components/ui'
import ChatThread from '@/components/ChatThread'

// Route /messages/:id — wrapper mỏng xử lý 'new?to=' rồi nhúng ChatThread
export default function ChatPage() {
  const { id } = useParams()
  const [params] = useSearchParams()

  // Hỗ trợ /messages/new?to=<userId>: tạo (hoặc lấy) conversation direct rồi vào chat
  const targetUserId = params.get('to')
  const direct = useMutation({
    mutationFn: (uid: number) => convApi.createDirect(uid),
  })

  const conversationId = id === 'new' ? direct.data?.conversation_id : Number(id)

  useEffect(() => {
    if (id === 'new' && targetUserId && direct.isIdle) direct.mutate(Number(targetUserId))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, targetUserId])

  if (id === 'new' && direct.isPending) return <Spinner label="Đang tạo cuộc trò chuyện..." />
  if (id === 'new' && direct.isError) return <ErrorBox error={direct.error} />
  if (!conversationId) return <ErrorBox error={new Error('Thiếu conversation_id')} />

  return (
    <div className="card !p-0 flex flex-col h-[calc(100vh-180px)] min-h-[400px]">
      <ChatThread conversationId={conversationId} />
    </div>
  )
}
