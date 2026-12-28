import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { reviewApi } from '@/api/endpoints'
import { toast } from '@/lib/toast'
import { CardSkeleton, ErrorBox, Modal, OptionImage } from '@/components/ui'

// So sánh câu đang duyệt với các câu trùng trong ngân hàng và xử lý câu cũ bị sai đáp án
export default function DuplicateMatches({ sessionId, questionId, onClose }: { sessionId: number; questionId: number | null; onClose: () => void }) {
  const qc = useQueryClient()
  const key = ['duplicate-matches', sessionId, questionId]
  const q = useQuery({ queryKey: key, queryFn: () => reviewApi.duplicateMatches(sessionId, questionId!), enabled: questionId != null })
  const [reasons, setReasons] = useState<Record<number, string>>({})
  const resolve = useMutation({
    mutationFn: (v: { matchId: number; action: 'WITHDRAW' | 'REQUEST_REVIEW' }) =>
      reviewApi.resolveDuplicate(sessionId, questionId!, v.matchId, v.action, (reasons[v.matchId] ?? '').trim()),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: key })
      toast('Đã xử lý câu trong ngân hàng', 'success')
    },
    onError: (e: Error) => toast(e.message, 'error'),
  })
  return (
    <Modal open={questionId != null} onClose={onClose} title={`Câu giống câu #${questionId ?? ''}`}>
      {q.isPending && <CardSkeleton />}
      {q.isError && <ErrorBox error={q.error} onRetry={() => q.refetch()} />}
      {q.isSuccess && q.data.length === 0 && <p className="text-sm text-textMuted">Không có câu đối sánh trong ngân hàng.</p>}
      <div className="space-y-3 max-h-[60vh] overflow-y-auto">
        {q.data?.map((m) => (
          <div key={m.question_id} className="rounded-lg border border-border p-3 space-y-2 text-sm">
            <p className="whitespace-pre-wrap [overflow-wrap:anywhere]"><b>#{m.question_id}</b> {m.content}</p>
            {m.options?.map((o) => (
              <div key={o.key} className={`rounded px-2 py-1 ${o.is_correct ? 'bg-success/10 text-success font-medium' : 'bg-bg'}`}><b>{o.key}.</b> {o.text}<OptionImage option={o} /></div>
            ))}
            {m.explanation && <p className="text-xs text-textMuted">Giải thích: {m.explanation}</p>}
            {m.withdrawn ? (
              <p className="text-xs text-danger">Câu này đã được thu hồi khỏi ngân hàng.</p>
            ) : m.review_requested ? (
              <p className="text-xs text-warningText">Đã gửi đề nghị xem xét.</p>
            ) : m.bank_action ? (
              <div className="flex gap-2">
                <input
                  className="input" maxLength={500} placeholder="Lý do" aria-label={`Lý do xử lý câu ${m.question_id}`}
                  value={reasons[m.question_id] ?? ''} onChange={(e) => setReasons((r) => ({ ...r, [m.question_id]: e.target.value }))}
                />
                <button
                  className="btn-ghost text-danger shrink-0" disabled={resolve.isPending || !reasons[m.question_id]?.trim()}
                  onClick={() => resolve.mutate({ matchId: m.question_id, action: m.bank_action! })}
                >
                  {m.bank_action === 'WITHDRAW' ? 'Thu hồi câu này' : 'Đề nghị xem xét'}
                </button>
              </div>
            ) : null}
          </div>
        ))}
      </div>
    </Modal>
  )
}
