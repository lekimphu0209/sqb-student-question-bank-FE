import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Clock, FileText, GraduationCap, Search, TrendingUp, User as UserIcon, BookOpen, Users as UsersIcon } from 'lucide-react'
import { searchApi } from '@/api/endpoints'
import type { SearchResultItem } from '@/api/types'
import { Avatar } from './ui'

function ResultRow({ item, onPick }: { item: SearchResultItem; onPick: (to: string) => void }) {
  // User: avatar + tên; các loại khác: icon + trích dẫn
  if (item.type === 'USER' && item.user) {
    const u = item.user
    return (
      <button className="dropdown-item w-full text-left" onClick={() => onPick(`/users/${u.user_id}`)}>
        <Avatar src={u.avatar_url} frame={u.avatar_frame_url} name={u.full_name} size={34} />
        <span className="flex-1 truncate">{u.full_name}</span>
        <UserIcon size={15} className="text-textMuted" />
      </button>
    )
  }
  const icon =
    item.type === 'POST' ? <FileText size={16} /> :
    item.type === 'QUESTION' ? <BookOpen size={16} /> :
    item.type === 'SESSION' ? <UsersIcon size={16} /> :
    <GraduationCap size={16} />
  const to = item.type === 'POST' && item.post ? `/posts/${item.post.post_id}`
    : item.type === 'SESSION' && item.session ? `/sessions/${item.session.session_id}/practice`
    : item.type === 'QUESTION' && item.question?.session_id ? `/sessions/${item.question.session_id}/practice` : null
  const label =
    item.post?.content ?? item.question?.content ?? item.session?.title ?? item.subject?.name ?? ''
  return (
    <button className="dropdown-item w-full text-left" onClick={() => onPick(to ?? '/search?query=' + encodeURIComponent(label.slice(0, 60)))}>
      <span className="w-9 h-9 rounded-full bg-secondaryBtn flex items-center justify-center shrink-0 text-textMuted">
        {icon}
      </span>
      <span className="flex-1 truncate text-textMuted text-sm">{label}</span>
    </button>
  )
}

// Ô tìm kiếm pill trên navbar: focus mở dropdown gợi ý + lịch sử đã lưu
export default function HeaderSearch() {
  const navigate = useNavigate()
  const qc = useQueryClient()
  const [kw, setKw] = useState('')
  const [deb, setDeb] = useState('')
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const t = setTimeout(() => setDeb(kw.trim()), 300)
    return () => clearTimeout(t)
  }, [kw])

  // Phím tắt "/" focus ô tìm kiếm (kiểu FB), bỏ qua khi đang gõ trong input khác
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey) return
      const el = e.target as HTMLElement
      if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable) return
      e.preventDefault()
      ref.current?.querySelector('input')?.focus()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [])

  useEffect(() => {
    if (!open) return
    const h = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', h)
    return () => document.removeEventListener('mousedown', h)
  }, [open])

  const results = useQuery({
    queryKey: ['header-search', deb],
    queryFn: () => searchApi.run(deb, 'ALL', null, 6),
    enabled: open && deb.length > 0,
  })
  const saved = useQuery({
    queryKey: ['search-saved'],
    queryFn: searchApi.saved,
    enabled: open && deb.length === 0,
  })

  function remember(q: string) {
    searchApi.save(q).then(() => qc.invalidateQueries({ queryKey: ['search-saved'] })).catch(() => {})
  }
  function go(to: string) {
    setOpen(false)
    navigate(to)
  }
  function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!kw.trim()) return
    remember(kw.trim())
    go(`/search?query=${encodeURIComponent(kw.trim())}`)
  }
  function pickQuery(q: string) {
    setKw(q)
    remember(q)
    go(`/search?query=${encodeURIComponent(q)}`)
  }

  return (
    <div ref={ref} className="relative hidden sm:block w-60 xl:w-64">
      <form onSubmit={submit}>
        <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-textMuted pointer-events-none" />
        <input
          className="input-pill !pl-9"
          placeholder="Tìm kiếm trên SQB"
          aria-label="Tìm kiếm"
          value={kw}
          onFocus={() => setOpen(true)}
          onChange={(e) => setKw(e.target.value)}
        />
      </form>

      {open && (
        <div className="dropdown absolute left-0 top-full mt-2 w-80 max-h-[70vh] overflow-y-auto p-2 z-40">
          {deb.length === 0 ? (
            <>
              {(saved.data?.saved_searches.length ?? 0) > 0 && (
                <>
                  <div className="px-3 pt-1 pb-1 text-xs font-semibold text-textMuted">Tìm kiếm gần đây</div>
                  {saved.data!.saved_searches.slice(0, 6).map((s) => (
                    <button key={s.saved_search_id} className="dropdown-item w-full" onClick={() => pickQuery(s.query_text)}>
                      <Clock size={16} className="text-textMuted shrink-0" />
                      <span className="flex-1 truncate text-left">{s.query_text}</span>
                    </button>
                  ))}
                </>
              )}
              {(saved.data?.trending_searches.length ?? 0) > 0 && (
                <>
                  <div className="px-3 pt-2 pb-1 text-xs font-semibold text-textMuted">Nổi bật</div>
                  {saved.data!.trending_searches.slice(0, 6).map((t, i) => (
                    <button key={i} className="dropdown-item w-full" onClick={() => pickQuery(t)}>
                      <TrendingUp size={16} className="text-textMuted shrink-0" />
                      <span className="flex-1 truncate text-left">{t}</span>
                    </button>
                  ))}
                </>
              )}
              {saved.isPending && <p className="px-3 py-2 text-sm text-textMuted">Đang tải...</p>}
              {saved.isSuccess && saved.data.saved_searches.length === 0 && saved.data.trending_searches.length === 0 && (
                <p className="px-3 py-2 text-sm text-textMuted">Nhập từ khoá để tìm bài viết, người dùng, câu hỏi...</p>
              )}
            </>
          ) : (
            <>
              {results.isPending && <p className="px-3 py-2 text-sm text-textMuted">Đang tìm...</p>}
              {results.data?.items.map((item, i) => (
                <ResultRow key={i} item={item} onPick={go} />
              ))}
              {results.isSuccess && results.data.items.length === 0 && (
                <p className="px-3 py-2 text-sm text-textMuted">Không có kết quả phù hợp.</p>
              )}
              <button className="dropdown-item w-full text-primary" onClick={submit as never}>
                <Search size={16} className="shrink-0" />
                <span className="flex-1 truncate text-left">Xem tất cả kết quả cho “{deb}”</span>
              </button>
            </>
          )}
        </div>
      )}
    </div>
  )
}
