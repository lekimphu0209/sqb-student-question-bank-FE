import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Trash2 } from 'lucide-react'
import { convApi } from '@/api/endpoints'
import type { ConvMember } from '@/api/types'
import { useAuthStore } from '@/store/auth'
import { toast } from '@/lib/toast'
import GroupPicker from '@/components/GroupPicker'
import { Avatar, Badge, CardSkeleton, ConfirmModal, ErrorBox, Modal } from '@/components/ui'

// Modal quản lý thành viên nhóm: xem DS, thêm bạn bè, xoá, đổi vai trò
export default function ChatMembersModal({ cid, open, onClose }: { cid: number; open: boolean; onClose: () => void }) {
  const me = useAuthStore((s) => s.user)
  const qc = useQueryClient()
  const [picked, setPicked] = useState<number[]>([])

  const members = useQuery({
    queryKey: ['conv-members', cid],
    queryFn: () => convApi.members(cid),
    enabled: open,
  })

  const [removing, setRemoving] = useState<ConvMember | null>(null)
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['conv-members', cid] })
    qc.invalidateQueries({ queryKey: ['conversations'] }) // số thành viên ở đầu khung chat
  }
  const add = useMutation({
    mutationFn: () => convApi.addMembers(cid, picked),
    onSuccess: () => {
      setPicked([])
      refresh()
      qc.invalidateQueries({ queryKey: ['group-candidates'] })
      toast('Đã thêm bạn bè, người còn lại sẽ nhận lời mời', 'success')
    },
    onError: (e: Error) => toast(e.message, 'error'),
  })
  const remove = useMutation({
    mutationFn: (uid: number) => convApi.removeMember(cid, uid),
    onSuccess: () => {
      setRemoving(null)
      refresh()
      toast('Đã xoá khỏi nhóm', 'success')
    },
  })
  const setRole = useMutation({
    mutationFn: ({ uid, role }: { uid: number; role: 'VILLAGE_ELDER' | 'VILLAGER' }) => convApi.setMemberRole(cid, uid, role),
    onSuccess: refresh,
    onError: (e: Error) => toast(e.message, 'error'),
  })

  // Theo openapi chỉ Tù trưởng (CHIEF) được đổi vai trò; ADMIN là giá trị cũ
  const isChief = (m: ConvMember) => m.role === 'CHIEF' || m.role === 'ADMIN'
  const iAmChief = (members.data?.items ?? []).some((m) => m.user_id === me?.user_id && isChief(m))
  const iAmElder = (members.data?.items ?? []).some((m) => m.user_id === me?.user_id && m.role === 'VILLAGE_ELDER')
  // Trưởng nhóm xoá được mọi người, phó nhóm chỉ xoá được thành viên thường
  const canRemove = (m: ConvMember) => m.user_id !== me?.user_id && (iAmChief || (iAmElder && !isChief(m) && m.role !== 'VILLAGE_ELDER'))

  return (
    <>
    <Modal open={open} onClose={onClose} title="Thành viên nhóm">
      {members.isPending && <CardSkeleton />}
      {members.isError && <ErrorBox error={members.error} onRetry={() => members.refetch()} />}
      <div className="max-h-56 overflow-y-auto space-y-1">
        {members.data?.items.map((m) => (
          <div key={m.user_id} className="flex items-center gap-2.5 rounded-md px-2 py-1.5">
            <Avatar src={m.avatar_url} frame={m.frame_url} name={m.full_name} size={30} />
            <span className="text-sm flex-1 truncate">{m.full_name}</span>
            {isChief(m) && <Badge tone="primary">Trưởng nhóm</Badge>}
            {m.role === 'VILLAGE_ELDER' && <Badge tone="primary">Phó nhóm</Badge>}
            {canRemove(m) && (
              <div className="flex gap-1">
                {iAmChief && <button
                  className="btn-ghost !p-1 text-xs"
                  title={m.role === 'VILLAGE_ELDER' ? 'Hạ xuống thành viên' : 'Đặt làm phó nhóm'}
                  onClick={() => setRole.mutate({ uid: m.user_id, role: m.role === 'VILLAGE_ELDER' ? 'VILLAGER' : 'VILLAGE_ELDER' })}
                >
                  {m.role === 'VILLAGE_ELDER' ? 'Hạ' : 'Phó nhóm'}
                </button>}
                <button
                  className="btn-ghost !p-1 text-xs text-danger"
                  title="Xoá khỏi nhóm"
                  aria-label={`Xoá ${m.full_name} khỏi nhóm`}
                  onClick={() => { remove.reset(); setRemoving(m) }}
                >
                  <Trash2 size={13} />
                </button>
              </div>
            )}
          </div>
        ))}
      </div>

      <div>
        <label className="label">Thêm người vào nhóm ({picked.length})</label>
        <GroupPicker enabled={open} conversationId={cid} picked={picked} onChange={setPicked} />
      </div>
      <div className="flex justify-end gap-2">
        <button className="btn-ghost" onClick={onClose}>Đóng</button>
        <button className="btn-primary" disabled={picked.length === 0 || add.isPending} onClick={() => add.mutate()}>
          {add.isPending ? 'Đang thêm...' : 'Thêm vào nhóm'}
        </button>
      </div>
    </Modal>
    {removing && (
      <ConfirmModal title="Xoá khỏi nhóm?" confirmLabel="Xoá" pending={remove.isPending} error={remove.error} onConfirm={() => remove.mutate(removing.user_id)} onClose={() => setRemoving(null)}>
        <p><b>{removing.full_name}</b> sẽ không xem và nhắn trong nhóm được nữa.</p>
      </ConfirmModal>
    )}
    </>
  )
}
