import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { topicApi } from '@/api/endpoints'
import type { Topic } from '@/api/types'
import { toast } from '@/lib/toast'
import { CardSkeleton, ErrorBox } from '@/components/ui'

// Giảng viên quản lý chủ đề của môn: thêm, đổi tên, ngừng/bật lại
export default function SubjectTopics({ subjectId }: { subjectId: number }) {
  const qc = useQueryClient()
  const [name, setName] = useState('')
  const [edit, setEdit] = useState<{ id: number; name: string } | null>(null)
  const q = useQuery({ queryKey: ['lecturer-topics', subjectId], queryFn: () => topicApi.manage(subjectId) })
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['lecturer-topics', subjectId] })
    qc.invalidateQueries({ queryKey: ['topics', subjectId] })
  }
  const add = useMutation({
    mutationFn: () => topicApi.create(subjectId, name.trim()),
    onSuccess: () => {
      setName('')
      refresh()
      toast('Đã thêm chủ đề', 'success')
    },
    onError: (e: Error) => toast(e.message, 'error'),
  })
  const save = useMutation({
    mutationFn: (t: Topic) => topicApi.update(subjectId, t),
    onSuccess: () => {
      setEdit(null)
      toast('Đã lưu chủ đề', 'success')
    },
    onError: (e: Error) => toast(e.message, 'error'),
    onSettled: refresh, // 412: người khác vừa sửa, tải lại bản mới
  })
  return (
    <div className="space-y-2">
      {q.isPending && <CardSkeleton />}
      {q.isError && <ErrorBox error={q.error} onRetry={() => q.refetch()} />}
      {q.isSuccess && q.data.length === 0 && <p className="text-xs text-textMuted">Môn này chưa có chủ đề.</p>}
      {q.data?.map((t) => (
        <div key={t.id} className="flex items-center gap-2 rounded-md bg-bg/50 px-2 py-1.5">
          {edit?.id === t.id ? (
            <>
              <input className="input flex-1" maxLength={100} aria-label="Tên chủ đề" value={edit.name} onChange={(e) => setEdit({ id: t.id, name: e.target.value })} />
              <button className="btn-primary" disabled={!edit.name.trim() || save.isPending} onClick={() => save.mutate({ ...t, name: edit.name.trim() })}>Lưu</button>
              <button className="btn-ghost" onClick={() => setEdit(null)}>Huỷ</button>
            </>
          ) : (
            <>
              <span className={`flex-1 text-sm ${t.active ? '' : 'line-through text-textMuted'}`}>{t.name}</span>
              <button className="btn-ghost text-xs" onClick={() => setEdit({ id: t.id, name: t.name })}>Đổi tên</button>
              <button className="btn-ghost text-xs" disabled={save.isPending} onClick={() => save.mutate({ ...t, active: !t.active })}>{t.active ? 'Ngừng dùng' : 'Dùng lại'}</button>
            </>
          )}
        </div>
      ))}
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (name.trim()) add.mutate() }}>
        <input className="input" maxLength={100} placeholder="Tên chủ đề mới" aria-label="Tên chủ đề mới" value={name} onChange={(e) => setName(e.target.value)} />
        <button className="btn-primary shrink-0" disabled={!name.trim() || add.isPending}>Thêm</button>
      </form>
    </div>
  )
}
