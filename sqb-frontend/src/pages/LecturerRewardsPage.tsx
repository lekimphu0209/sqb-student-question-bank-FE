import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Award, CheckSquare } from 'lucide-react'
import { classApi, gameApi, postApi } from '@/api/endpoints'
import type { ClassStudent, LeaderboardEntry, Post } from '@/api/types'
import { Avatar, CardSkeleton, EmptyState, ErrorBox, Modal, PageHeader, timeAgo } from '@/components/ui'
import { toast } from '@/lib/toast'

const NOTE_MAX = 500
const PAGE = 50
const MAX_PAGES = 6

// Bảng xếp hạng theo môn trả theo trang; gom đủ để ghép điểm vào danh sách lớp
async function subjectPoints(subjectId: number) {
  const map = new Map<number, LeaderboardEntry>()
  let after: string | number | null = null
  for (let i = 0; i < MAX_PAGES; i++) {
    const page = await gameApi.leaderboard('SUBJECT', subjectId, after, PAGE)
    for (const e of page.entries ?? []) map.set(e.user_id, e)
    if (!page.pagination?.has_next || page.pagination.after == null) return { map, complete: true }
    after = page.pagination.after
  }
  return { map, complete: false }
}

function HonorNote({ post }: { post: Post }) {
  const qc = useQueryClient()
  const [text, setText] = useState(post.lecturer_note ?? '')
  const save = useMutation({
    mutationFn: () => postApi.lecturerNotes(post.post_id, text.trim()),
    onSuccess: () => {
      toast('Đã lưu lời khen', 'success')
      qc.invalidateQueries({ queryKey: ['honor-posts'] })
    },
    onError: (e: Error) => toast(e.message, 'error'),
  })
  return (
    <div className="rounded-lg border border-border p-3 space-y-2">
      <p className="text-sm whitespace-pre-wrap line-clamp-4">{post.content}</p>
      <p className="text-xs text-textMuted">{timeAgo(post.created_at)} · <Link className="text-primary hover:underline" to={`/posts/${post.post_id}`}>Xem bài</Link></p>
      <textarea className="input min-h-[60px] text-sm" aria-label="Lời khen" placeholder="Lời khen cho sinh viên" maxLength={NOTE_MAX} value={text} onChange={(e) => setText(e.target.value)} />
      <button className="btn-primary w-full" disabled={!text.trim() || text.trim() === post.lecturer_note || save.isPending} onClick={() => save.mutate()}>
        {save.isPending ? 'Đang lưu...' : 'Lưu lời khen'}
      </button>
    </div>
  )
}

function PraiseModal({ student, onClose }: { student: ClassStudent; onClose: () => void }) {
  const q = useQuery({
    queryKey: ['honor-posts', student.user_id],
    queryFn: async () => {
      const r = await postApi.ofUser(student.user_id, null, 50)
      return (r.items ?? []).filter((p) => p.post_type === 'QUESTION_APPROVED_NOTIFICATION' && p.can_edit_lecturer_note)
    },
  })
  return (
    <Modal open onClose={onClose} title={`Khen ${student.full_name}`}>
      <p className="text-sm text-textMuted">Lời khen hiện trên bài vinh danh của sinh viên. Bài này được tạo khi có câu hỏi được duyệt.</p>
      {q.isPending && <CardSkeleton />}
      {q.isError && <ErrorBox error={q.error} onRetry={() => q.refetch()} />}
      {q.isSuccess && q.data.length === 0 && <EmptyState>Chưa có bài vinh danh nào thuộc lớp bạn phụ trách.</EmptyState>}
      {q.data?.map((p) => <HonorNote key={p.post_id} post={p} />)}
    </Modal>
  )
}

export default function LecturerRewardsPage() {
  const [picked, setPicked] = useState<number | null>(null)
  const [praise, setPraise] = useState<ClassStudent | null>(null)
  const classes = useQuery({ queryKey: ['my-classes'], queryFn: classApi.myClasses })
  const cls = classes.data?.find((c) => c.course_class_id === picked) ?? classes.data?.[0]
  const students = useQuery({
    queryKey: ['class-students', cls?.course_class_id],
    queryFn: () => classApi.students(cls!.course_class_id),
    enabled: !!cls,
  })
  const points = useQuery({ queryKey: ['subject-points', cls?.subject_id], queryFn: () => subjectPoints(cls!.subject_id), enabled: !!cls })

  const list: ClassStudent[] = Array.isArray(students.data) ? students.data : (students.data?.items ?? [])
  const rows = list
    .map((s) => ({ s, p: points.data?.map.get(s.user_id)?.total_points }))
    .sort((a, b) => (b.p ?? 0) - (a.p ?? 0) || a.s.full_name.localeCompare(b.s.full_name, 'vi'))
  const show = (p?: number) => (p != null ? p.toLocaleString('vi-VN') : points.isPending ? '...' : points.isError || !points.data?.complete ? '—' : '0')

  return (
    <>
      <PageHeader title="Thưởng điểm" desc="Điểm của sinh viên theo môn và lời khen của giảng viên.">
        <Link to="/lecturer/review" className="btn-primary inline-flex items-center gap-1.5"><CheckSquare size={16} /> Duyệt để thưởng</Link>
      </PageHeader>
      <div className="card text-sm flex gap-3">
        <Award size={20} className="text-primary shrink-0" />
        <p>Hệ thống tự cộng điểm cho sinh viên khi bạn <b>chốt phiên</b> có câu được duyệt. Bạn quyết định câu nào được thưởng, còn mức điểm do hệ thống tính.</p>
      </div>

      {classes.isPending && <CardSkeleton />}
      {classes.isError && <ErrorBox error={classes.error} onRetry={() => classes.refetch()} />}
      {classes.isSuccess && !cls && <EmptyState>Bạn chưa phụ trách lớp nào trong học kỳ này.</EmptyState>}
      {cls && (
        <>
          <select className="input" aria-label="Lớp học phần" value={cls.course_class_id} onChange={(e) => setPicked(Number(e.target.value))}>
            {classes.data!.map((c) => <option key={c.course_class_id} value={c.course_class_id}>{c.class_code} · {c.subject_name}</option>)}
          </select>
          {students.isPending && <CardSkeleton />}
          {students.isError && <ErrorBox error={students.error} onRetry={() => students.refetch()} />}
          {points.isError && <ErrorBox error={points.error} onRetry={() => points.refetch()} />}
          {students.isSuccess && rows.length === 0 && <EmptyState>Lớp chưa có sinh viên nào.</EmptyState>}
          {rows.length > 0 && (
            <ul className="card !p-0 divide-y divide-border">
              {rows.map(({ s, p }) => (
                <li key={s.user_id} className="flex items-center gap-3 px-4 py-3">
                  <Avatar src={s.avatar_url ?? ''} name={s.full_name} size={36} />
                  <div className="flex-1 min-w-0">
                    <Link to={`/users/${s.user_id}`} className="block text-sm font-semibold truncate hover:underline">{s.full_name}</Link>
                    <span className="text-xs text-textMuted">{s.student_code}</span>
                  </div>
                  <span className="text-sm font-semibold whitespace-nowrap">{show(p)} điểm</span>
                  <button className="btn-ghost shrink-0" onClick={() => setPraise(s)}>Khen</button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
      {praise && <PraiseModal student={praise} onClose={() => setPraise(null)} />}
    </>
  )
}
