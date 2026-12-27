import { useNavigate } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { convApi } from '@/api/endpoints'
import { toast } from '@/lib/toast'
import { Avatar } from '@/components/ui'

// Lời mời vào nhóm chat đang chờ mình trả lời
export default function GroupInvites() {
  const qc = useQueryClient()
  const navigate = useNavigate()
  const q = useQuery({ queryKey: ['group-invites'], queryFn: convApi.groupInvitations })
  const answer = useMutation({
    mutationFn: async ({ id, accept }: { id: number; accept: boolean }) =>
      accept ? convApi.acceptInvitation(id) : (await convApi.declineInvitation(id), null),
    onSuccess: (convId) => {
      qc.invalidateQueries({ queryKey: ['group-invites'] })
      if (convId == null) return toast('Đã từ chối lời mời', 'success')
      qc.invalidateQueries({ queryKey: ['conversations'] })
      navigate(`/messages/${convId}`)
    },
    onError: (e: Error) => {
      qc.invalidateQueries({ queryKey: ['group-invites'] })
      toast(e.message, 'error')
    },
  })
  if (!q.data?.items.length) return null
  return (
    <div className="px-3 pb-2 space-y-2">
      <h2 className="text-sm font-semibold">Lời mời vào nhóm</h2>
      {q.data.items.map((i) => (
        <div key={i.invitation_id} className="rounded-lg bg-bg p-2.5 space-y-2">
          <div className="flex items-center gap-2.5">
            <Avatar src={i.group_avatar_url} name={i.group_name} size={36} />
            <div className="min-w-0 text-sm">
              <div className="font-semibold truncate">{i.group_name}</div>
              <div className="text-xs text-textMuted truncate">{i.inviter_name} mời bạn</div>
            </div>
          </div>
          <div className="flex gap-2">
            <button className="btn-primary flex-1" disabled={answer.isPending} onClick={() => answer.mutate({ id: i.invitation_id, accept: true })}>Tham gia</button>
            <button className="btn-ghost flex-1" disabled={answer.isPending} onClick={() => answer.mutate({ id: i.invitation_id, accept: false })}>Từ chối</button>
          </div>
        </div>
      ))}
    </div>
  )
}
