import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ChevronDown, ChevronRight, UserPlus } from 'lucide-react'
import { classApi } from '@/api/endpoints'
import type { ClassStudent, CourseClass, LecturerInfo } from '@/api/types'
import { Avatar, CardSkeleton, EmptyState, ErrorBox, PageHeader } from '@/components/ui'
import { toast } from '@/lib/toast'
import SubjectTopics from '@/components/SubjectTopics'

function asItems<T>(d: { items: T[] } | T[] | undefined): T[] {
  if (!d) return []
  return Array.isArray(d) ? d : (d.items ?? [])
}

// Danh sách SV trong lớp + form gán SV bằng MSSV
function ClassStudents({ cls }: { cls: CourseClass }) {
  const qc = useQueryClient()
  const [codes, setCodes] = useState('')
  const [expanded, setExpanded] = useState(false)

  const students = useQuery({
    queryKey: ['class-students', cls.course_class_id],
    queryFn: () => classApi.students(cls.course_class_id),
    enabled: expanded,
  })

  const assign = useMutation({
    mutationFn: () =>
      classApi.assignStudents(cls.course_class_id, {
        student_codes: codes.split(/[\s,;]+/).map((s) => s.trim()).filter(Boolean),
      }),
    onSuccess: (r) => {
      // Giữ lại mã không tìm thấy trong ô để sửa rồi gán lại
      setCodes((r?.not_found_codes ?? []).join(', '))
      qc.invalidateQueries({ queryKey: ['lecturer-classes'] })
      qc.invalidateQueries({ queryKey: ['my-classes'] })
      qc.invalidateQueries({ queryKey: ['class-students', cls.course_class_id] })
      if (r?.not_found_count) toast(`Không tìm thấy MSSV: ${(r.not_found_codes ?? []).join(', ')}`, 'error')
      else toast('Đã gán sinh viên vào lớp', 'success')
    },
    onError: (e: Error) => toast(e.message, 'error'),
  })

  const items: ClassStudent[] = asItems(students.data)

  return (
    <div className="space-y-2">
      <button
        className="btn-ghost text-xs flex items-center gap-1"
        onClick={() => setExpanded((v) => !v)}
      >
        {expanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
        {expanded ? 'Ẩn danh sách' : 'Xem danh sách sinh viên'}
      </button>
      {expanded && (
        <>
          {students.isPending && <CardSkeleton />}
          {students.isError && <ErrorBox error={students.error} onRetry={() => students.refetch()} />}
          {students.isSuccess && items.length === 0 && (
            <p className="text-xs text-textMuted">Lớp chưa có sinh viên nào.</p>
          )}
          <div className="grid sm:grid-cols-2 gap-1">
            {items.map((s) => (
              <div key={s.user_id} className="flex items-center gap-2 rounded-md px-2 py-1.5 bg-bg/50">
                <Avatar src={s.avatar_url ?? ''} name={s.full_name} size={26} />
                <span className="text-sm flex-1 truncate">{s.full_name}</span>
                <span className="text-xs text-textMuted font-mono">{s.student_code}</span>
              </div>
            ))}
          </div>
          <div className="flex gap-2 pt-1">
            <input
              className="input !py-1.5 text-sm flex-1"
              placeholder="Nhập MSSV, ngăn cách bởi dấu phẩy (vd: 20235233, 20235234)"
              value={codes}
              onChange={(e) => setCodes(e.target.value)}
            />
            <button
              className="btn-primary !py-1.5 text-sm shrink-0"
              disabled={!codes.trim() || assign.isPending}
              onClick={() => assign.mutate()}
            >
              <UserPlus size={14} className="mr-1" />
              {assign.isPending ? 'Đang gán...' : 'Gán SV'}
            </button>
          </div>
        </>
      )}
    </div>
  )
}

export default function LecturerClassesPage() {
  const classes = useQuery({ queryKey: ['lecturer-classes'], queryFn: () => classApi.all() })
  const lecturers = useQuery({ queryKey: ['lecturer-list'], queryFn: classApi.lecturers })

  const cls: CourseClass[] = asItems(classes.data)
  const lecs: LecturerInfo[] = asItems(lecturers.data)

  const subjects = [...new Map(cls.filter((c) => c.subject_id).map((c) => [c.subject_id, `${c.subject_code} · ${c.subject_name}`] as const))]

  return (
    <>
      <PageHeader title="Lớp học phần" />

      {classes.isPending && <CardSkeleton />}
      {classes.isError && <ErrorBox error={classes.error} onRetry={() => classes.refetch()} />}
      {classes.isSuccess && cls.length === 0 && (
        <EmptyState>Chưa có lớp học phần nào.</EmptyState>
      )}
      <div className="space-y-3">
        {cls.map((c) => (
          <div key={c.course_class_id} className="card space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <span className="font-semibold">{c.subject_name}</span>
                <span className="block sm:inline-block whitespace-nowrap text-xs text-textMuted sm:ml-2 font-mono">
                  {c.subject_code} · {c.class_code}
                </span>
              </div>
              <span className="text-xs text-textMuted shrink-0">{c.semester_name}</span>
            </div>
            <p className="text-xs text-textMuted">{c.total_students} sinh viên · GV: {c.lecturer_name}</p>
            <ClassStudents cls={c} />
          </div>
        ))}
      </div>

      {subjects.length > 0 && (
        <>
          <h2 className="font-semibold pt-2">Chủ đề môn học</h2>
          {subjects.map(([id, label]) => (
            <details key={id} className="card">
              <summary className="cursor-pointer text-sm font-semibold">{label}</summary>
              <div className="pt-3"><SubjectTopics subjectId={id} /></div>
            </details>
          ))}
        </>
      )}

      {lecs.length > 0 && (
        <>
          <h2 className="font-semibold pt-2">Đội ngũ giảng viên</h2>
          <div className="card !p-0 divide-y divide-border">
            {lecs.map((l) => (
              <div key={l.user_id ?? l.id} className="flex items-center gap-2.5 px-4 py-2.5">
                <Avatar src={l.avatar_url ?? ''} name={l.full_name} size={30} />
                <span className="text-sm flex-1 truncate">{l.full_name}</span>
                <span className="text-xs text-textMuted font-mono">{l.student_lecturer_code}</span>
                {l.school_faculty && <span className="text-xs text-textMuted">{l.school_faculty}</span>}
              </div>
            ))}
          </div>
        </>
      )}
    </>
  )
}
