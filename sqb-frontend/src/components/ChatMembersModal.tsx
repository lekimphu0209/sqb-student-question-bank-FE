import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Trash2 } from 'lucide-react'
import { convApi, friendApi } from '@/api/endpoints'
import type { ConvMember } from '@/api/types'
import { useAuthStore } from '@/store/auth'
import { toast } from '@/lib/toast'
import { Avatar, Badge, CardSkeleton, ErrorBox, Modal } from '@/components/ui'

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
  const friends = useQuery({
    queryKey: ['friends-for-group'],
    queryFn: () => friendApi.list(null, 50),
    enabled: open,
  })

  const refresh = () => qc.invalidateQueries({ queryKey: ['conv-members', cid] })
  const add = useMutation({
    mutationFn: () => convApi.addMembers(cid, picked),
    onSuccess: () => {
      setPicked([])
      refresh()
      toast('Đã thêm thành viên', 'success')
    },
    onError: (e: Error) => toast(e.message, 'error'),
  })
  const remove = useMutation({
    mutationFn: (uid: number) => convApi.removeMember(cid, uid),
    onSuccess: refresh,
    onError: (e: Error) => toast(e.message, 'error'),
  })
  const setRole = useMutation({
    mutationFn: ({ uid, role }: { uid: number; role: 'VILLAGE_ELDER' | 'VILLAGER' }) => convApi.setMemberRole(cid, uid, role),
    onSuccess: refresh,
    onError: (e: Error) => toast(e.message, 'error'),
  })

  const memberIds = new Set((members.data?.items ?? []).map((m) => m.user_id))
  // Theo openapi chỉ Tù trưởng (CHIEF) được đổi vai trò; ADMIN là giá trị cũ
  const isChief = (m: ConvMember) => m.role === 'CHIEF' || m.role === 'ADMIN'
  const iAmChief = (members.data?.items ?? []).some((m) => m.user_id === me?.user_id && isChief(m))
  const candidates = (friends.data?.items ?? []).filter((f) => !memberIds.has(f.user_id))

  return (
    <Modal open={open} onClose={onClose} title="Thành viên nhóm">
      {members.isPending && <CardSkeleton />}
      {members.isError && <ErrorBox error={members.error} onRetry={() => members.refetch()} />}
      <div className="max-h-56 overflow-y-auto space-y-1">
        {members.data?.items.map((m) => (
          <div key={m.user_id} className="flex items-center gap-2.5 rounded-md px-2 py-1.5">
            <Avatar src={m.avatar_url} name={m.full_name} size={30} />
            <span className="text-sm flex-1 truncate">{m.full_name}</span>
            {isChief(m) && <Badge tone="primary">Trưởng nhóm</Badge>}
            {m.role === 'VILLAGE_ELDER' && <Badge tone="primary">Phó nhóm</Badge>}
            {iAmChief && m.user_id !== me?.user_id && (
              <div className="flex gap-1">
                <button
                  className="btn-ghost !p-1 text-xs"
                  title={m.role === 'VILLAGE_ELDER' ? 'Hạ xuống thành viên' : 'Đặt làm phó nhóm'}
                  onClick={() => setRole.mutate({ uid: m.user_id, role: m.role === 'VILLAGE_ELDER' ? 'VILLAGER' : 'VILLAGE_ELDER' })}
                >
                  {m.role === 'VILLAGE_ELDER' ? 'Hạ' : 'Phó nhóm'}
                </button>
                <button
                  className="btn-ghost !p-1 text-xs text-danger"
                  title="Xoá khỏi nhóm"
                  onClick={() => remove.mutate(m.user_id)}
                >
                  <Trash2 size={13} />
                </button>
              </div>
            )}
          </div>
        ))}
      </div>

      <div>
        <label className="label">Thêm bạn bè vào nhóm ({picked.length})</label>
        <div className="max-h-40 overflow-y-auto space-y-0.5">
          {candidates.map((f) => (
            <label key={f.user_id} className="flex items-center gap-2.5 rounded-md px-2 py-1.5 hover:bg-hoverBg cursor-pointer">
              <input
                type="checkbox"
                checked={picked.includes(f.user_id)}
                onChange={() => setPicked((p) => (p.includes(f.user_id) ? p.filter((x) => x !== f.user_id) : [...p, f.user_id]))}
              />
              <Avatar src={f.avatar_url} name={f.full_name} size={26} />
              <span className="text-sm truncate">{f.full_name}</span>
            </label>
          ))}
          {friends.isSuccess && candidates.length === 0 && (
            <p className="text-xs text-textMuted px-2 py-2">Tất cả bạn bè đã ở trong nhóm.</p>
          )}
        </div>
      </div>
      <div className="flex justify-end gap-2">
        <button className="btn-ghost" onClick={onClose}>Đóng</button>
        <button className="btn-primary" disabled={picked.length === 0 || add.isPending} onClick={() => add.mutate()}>
          {add.isPending ? 'Đang thêm...' : 'Thêm vào nhóm'}
        </button>
      </div>
    </Modal>
  )
}
