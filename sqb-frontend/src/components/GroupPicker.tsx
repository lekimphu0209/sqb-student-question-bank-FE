import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { convApi } from '@/api/endpoints'
import { Avatar, CardSkeleton, ErrorBox } from '@/components/ui'

// Chọn người vào nhóm: bạn bè được thêm ngay, người theo dõi/đang theo dõi sẽ nhận lời mời
export default function GroupPicker({
  picked, onChange, conversationId, enabled,
}: {
  picked: number[]
  onChange: (ids: number[]) => void
  conversationId?: number
  enabled: boolean
}) {
  const [kw, setKw] = useState('')
  const [search, setSearch] = useState('')
  useEffect(() => {
    const t = setTimeout(() => setSearch(kw.trim()), 300)
    return () => clearTimeout(t)
  }, [kw])
  const q = useQuery({
    queryKey: ['group-candidates', conversationId ?? 'new', search],
    queryFn: () => convApi.groupCandidates({ conversation_id: conversationId, search: search || undefined, limit: 50 }),
    enabled,
    placeholderData: (old) => old,
  })
  const toggle = (id: number) => onChange(picked.includes(id) ? picked.filter((x) => x !== id) : [...picked, id])

  return (
    <div className="space-y-2">
      <input className="input" placeholder="Tìm theo tên" aria-label="Tìm người thêm vào nhóm" value={kw} onChange={(e) => setKw(e.target.value)} />
      <div className="max-h-56 overflow-y-auto space-y-0.5">
        {q.isPending && enabled && <CardSkeleton />}
        {q.isError && <ErrorBox error={q.error} onRetry={() => q.refetch()} />}
        {q.data?.items.map((f) => (
          <label key={f.user_id} className="flex items-center gap-2.5 rounded-md px-2 py-1.5 hover:bg-hoverBg cursor-pointer">
            <input type="checkbox" checked={picked.includes(f.user_id)} onChange={() => toggle(f.user_id)} />
            <Avatar src={f.avatar_url} frame={f.frame_url} name={f.full_name} size={30} />
            <span className="text-sm truncate flex-1">{f.full_name}</span>
            {!f.friend && <span className="text-xs text-textMuted shrink-0">Gửi lời mời</span>}
          </label>
        ))}
        {q.isSuccess && q.data.items.length === 0 && (
          <p className="text-xs text-textMuted px-2 py-3">{search ? 'Không tìm thấy ai phù hợp.' : 'Chưa có ai để thêm. Hãy kết bạn hoặc theo dõi trước.'}</p>
        )}
      </div>
    </div>
  )
}
