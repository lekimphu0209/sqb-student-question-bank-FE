import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { badgeApi, gameApi, sessionApi, subjectApi } from '@/api/endpoints'
import { Avatar, Badge, CardSkeleton, EmptyState, ErrorBox, Tabs, timeAgo , resolveMediaUrl, statusLabel, PageHeader } from '@/components/ui'
import { CheckCircle2, Gamepad2, Medal, PartyPopper } from 'lucide-react'
import type { Submission } from '@/api/types'
import { toast } from '@/lib/toast'
import { useAuthStore } from '@/store/auth'
import OrganizeGames from '@/components/OrganizeGames'
import ErrorReports from '@/components/ErrorReports'

// Màu huy chương top 1-3 (vàng/bạc/đồng) — hex trung tính, không đụng token theme
const MEDAL_CLASS = ['text-[#B07F0F]', 'text-[#8492A3]', 'text-[#A8683A]']

const LECTURER_TABS = [
  { key: 'organize', label: 'Tổ chức minigame' },
  { key: 'reports', label: 'Xử lý báo lỗi' },
  { key: 'leaderboard', label: 'Bảng xếp hạng' },
  { key: 'badges', label: 'Huy hiệu' },
]

const TABS = [
  { key: 'play', label: 'Chơi minigame' },
  { key: 'leaderboard', label: 'Bảng xếp hạng' },
  { key: 'predictions', label: 'Dự đoán của tôi' },
  { key: 'my-reports', label: 'Báo lỗi của tôi' },
  { key: 'badges', label: 'Huy hiệu' },
]

const TIER_LABELS: Record<string, string> = { BRONZE: 'Đồng', SILVER: 'Bạc', GOLD: 'Vàng', PLATINUM: 'Bạch kim' }
const GAME_LABELS: Record<string, string> = {
  GAME_1_PARTICIPANTS: 'Đoán số bạn nộp bài',
  GAME_2_APPROVED_QUESTIONS: 'Đoán số câu được duyệt',
  GAME_3_AUTHOR_CONFIDENCE: 'Độ tự tin của tác giả',
  GAME_4_SUBJECT_BANK_SIZE: 'Đoán quy mô ngân hàng',
  GAME_5_REPORT_ERROR: 'Thợ săn lỗi',
  GAME_6_LLM_IDENTIFICATION: 'Tìm câu do AI tạo',
}
const TARGET_LABELS: Record<string, string> = { COURSE_CLASS: 'Lớp học phần', SESSION: 'Phiên câu hỏi', SUBJECT: 'Môn học', GAME6_SESSION: 'Phiên minigame' }
// Dự đoán là số đếm: chỉ nhận số nguyên không âm
const isCount = (v: string) => /^\d+$/.test(v.trim())

// Khung chung cho 1 game đặt dự đoán
function GameCard({
  title,
  desc,
  children,
  onSubmit,
  pending,
  error,
  disabled,
}: {
  title: string
  desc: string
  children: React.ReactNode
  onSubmit: () => void
  pending: boolean
  error?: string
  disabled?: boolean
}) {
  return (
    <div className="card space-y-2">
      <div>
        <div className="font-semibold text-sm flex items-center gap-2">
          <Gamepad2 size={15} className="text-primary" /> {title}
        </div>
        <div className="text-xs text-textMuted">{desc}</div>
      </div>
      {children}
      {error && <p className="error-text">{error}</p>}
      <button className="btn-primary w-full" disabled={disabled || pending} onClick={onSubmit}>
        {pending ? 'Đang đặt...' : 'Đặt dự đoán'}
      </button>
    </div>
  )
}

// Tab chơi minigame: Game 1 (số SV nộp bài), Game 2 (câu LLM/người được duyệt), Game 4 (quy mô ngân hàng), Game 6 (thứ 7)
function PlayTab() {
  // Lời mời của giảng viên dẫn tới /games?tab=play&class=..&subject=.. để chọn sẵn
  const [params] = useSearchParams()
  const qc = useQueryClient()
  const [err, setErr] = useState<Record<string, string>>({})
  const done = (key: string) => () => {
    setErr((e) => ({ ...e, [key]: '' }))
    qc.invalidateQueries({ queryKey: ['my-predictions'] })
    qc.invalidateQueries({ queryKey: ['game1-classes'] })
    toast('Đã ghi nhận dự đoán của bạn!', 'success')
  }
  const fail = (key: string) => (e: Error) => setErr((x) => ({ ...x, [key]: e.message }))

  // ---- Game 1: đoán số SV nộp bài ngày mai ----
  const classes = useQuery({ queryKey: ['game1-classes'], queryFn: gameApi.game1Classes })
  const [classId, setClassId] = useState<number | ''>(Number(params.get('class')) || '')
  const [cnt1, setCnt1] = useState('')
  const g1 = useMutation({
    mutationFn: () => gameApi.predictParticipants(Number(classId), Number(cnt1)),
    onSuccess: done('g1'),
    onError: fail('g1'),
  })

  // ---- Game 2: đoán số câu LLM/con người được duyệt của 1 phiên ----
  const subs = useQuery({ queryKey: ['g2-sessions'], queryFn: () => sessionApi.mySubmissions(null, 20) })
  const sessions: Submission[] = subs.data?.contents ?? subs.data?.items ?? subs.data?.content ?? []
  const [sessId, setSessId] = useState<number | ''>('')
  const [llm, setLlm] = useState('')
  const [human, setHuman] = useState('')
  const g2 = useMutation({
    mutationFn: () => gameApi.predictApprovedQuestions(Number(sessId), Number(llm || 0), Number(human || 0)),
    onSuccess: done('g2'),
    onError: fail('g2'),
  })

  // ---- Game 4: đoán quy mô ngân hàng câu hỏi cuối kỳ ----
  const subjects = useQuery({ queryKey: ['subjects'], queryFn: subjectApi.all })
  const [subId, setSubId] = useState<number | ''>(Number(params.get('subject')) || '')
  const [bank, setBank] = useState('')
  const g4 = useMutation({
    mutationFn: () => gameApi.predictBankSize(Number(subId), Number(bank)),
    onSuccess: done('g4'),
    onError: fail('g4'),
  })

  // ---- Game 6: phiên phán đoán câu AI (chỉ mở thứ 7) ----
  const g6q = useQuery({ queryKey: ['game6-active'], queryFn: gameApi.game6Active, retry: false })
  const [picked6, setPicked6] = useState<number[]>([])
  const g6 = useMutation({
    mutationFn: () => gameApi.game6Submit((g6q.data!.session_id ?? g6q.data!.minigame_session_id)!, picked6),
    onSuccess: done('g6'),
    onError: fail('g6'),
  })

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <GameCard
        title="Game 1 — Bao nhiêu bạn nộp bài?"
        desc="Đoán số sinh viên sẽ nộp phiên đề xuất ngày mai trong lớp"
        pending={g1.isPending}
        error={err.g1}
        disabled={!classId || !isCount(cnt1)}
        onSubmit={() => g1.mutate()}
      >
        <select className="input" value={classId} onChange={(e) => setClassId(Number(e.target.value) || '')}>
          <option value="">-- Chọn lớp học phần --</option>
          {classes.data?.map((c) => (
            <option key={c.course_class_id} value={c.course_class_id}>
              {c.class_code} — {c.subject_name}{c.already_predicted ? ' (đã đoán)' : ''}
            </option>
          ))}
        </select>
        <input
          type="number" min={0} className="input" placeholder="Số sinh viên dự đoán"
          value={cnt1} onChange={(e) => setCnt1(e.target.value)}
        />
      </GameCard>

      <GameCard
        title="Game 2 — Câu nào sẽ được duyệt?"
        desc="Đoán số câu hỏi LLM và con người được duyệt trong một phiên"
        pending={g2.isPending}
        error={err.g2}
        disabled={!sessId || (!llm && !human) || (!!llm && !isCount(llm)) || (!!human && !isCount(human))}
        onSubmit={() => g2.mutate()}
      >
        <select className="input" value={sessId} onChange={(e) => setSessId(Number(e.target.value) || '')}>
          <option value="">-- Chọn phiên của bạn --</option>
          {sessions.map((s) => (
            <option key={s.session_id} value={s.session_id}>
              #{s.session_id} — {s.subject_name}{s.status ? ' (' + statusLabel(s.status) + ')' : ''}
            </option>
          ))}
        </select>
        <div className="flex gap-2">
          <input type="number" min={0} className="input" placeholder="Số câu LLM" value={llm} onChange={(e) => setLlm(e.target.value)} />
          <input type="number" min={0} className="input" placeholder="Số câu con người" value={human} onChange={(e) => setHuman(e.target.value)} />
        </div>
      </GameCard>

      <GameCard
        title="Game 4 — Ngân hàng lớn cỡ nào?"
        desc="Đoán tổng số câu hỏi trong ngân hàng môn học cuối kỳ"
        pending={g4.isPending}
        error={err.g4}
        disabled={!subId || !isCount(bank)}
        onSubmit={() => g4.mutate()}
      >
        <select className="input" value={subId} onChange={(e) => setSubId(Number(e.target.value) || '')}>
          <option value="">-- Chọn môn học --</option>
          {subjects.data?.map((s) => (
            <option key={s.subject_id} value={s.subject_id}>
              {s.code} - {s.name}
            </option>
          ))}
        </select>
        <input
          type="number" min={0} className="input" placeholder="Tổng số câu dự đoán"
          value={bank} onChange={(e) => setBank(e.target.value)}
        />
      </GameCard>

      <GameCard
        title="Game 6 — Đâu là câu AI tạo?"
        desc="Chọn các câu hỏi do AI tạo — phiên chỉ mở vào thứ 7 hàng tuần"
        pending={g6.isPending}
        error={g6q.isError ? 'Hiện không có phiên nào đang mở' : err.g6}
        disabled={!g6q.data || picked6.length === 0}
        onSubmit={() => g6.mutate()}
      >
        {g6q.data?.questions?.length ? (
          <div className="max-h-40 overflow-y-auto space-y-1">
            {g6q.data.questions.map((q) => (
              <label key={q.question_id} className="flex gap-2 text-sm items-start">
                <input
                  type="checkbox" className="mt-1"
                  checked={picked6.includes(q.question_id)}
                  onChange={(e) =>
                    setPicked6((p) => (e.target.checked ? [...p, q.question_id] : p.filter((x) => x !== q.question_id)))
                  }
                />
                <span className="line-clamp-2">{q.content}</span>
              </label>
            ))}
          </div>
        ) : (
          <p className="text-xs text-textMuted">Đợi phiên mở vào thứ 7 để tham gia.</p>
        )}
      </GameCard>
    </div>
  )
}

function LeaderboardTab() {
  const [period, setPeriod] = useState<'SEMESTER' | 'SUBJECT'>('SEMESTER')
  const [subjectId, setSubjectId] = useState<number | ''>('')
  const subjects = useQuery({ queryKey: ['subjects'], queryFn: subjectApi.all, enabled: period === 'SUBJECT' })
  const q = useQuery({
    queryKey: ['leaderboard', period, subjectId],
    queryFn: () => gameApi.leaderboard(period, subjectId || undefined, null, 50),
    enabled: period === 'SEMESTER' || !!subjectId,
  })
  const [kw, setKw] = useState('')
  const [search, setSearch] = useState('')
  useEffect(() => {
    const t = setTimeout(() => setSearch(kw.trim()), 300)
    return () => clearTimeout(t)
  }, [kw])
  const found = useQuery({
    queryKey: ['leaderboard-search', period, subjectId, search],
    queryFn: () => gameApi.searchLeaderboard(search, period, subjectId || undefined),
    enabled: !!search && (period === 'SEMESTER' || !!subjectId),
  })
  const needSubject = period === 'SUBJECT' && !subjectId
  const entries = search ? found.data?.entries ?? [] : q.data?.entries ?? []

  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <Tabs
          tabs={[
            { key: 'SEMESTER', label: 'Cả học kỳ' },
            { key: 'SUBJECT', label: 'Theo môn' },
          ]}
          active={period}
          onChange={(k) => setPeriod(k as 'SEMESTER' | 'SUBJECT')}
        />
        {period === 'SUBJECT' && (
          <select aria-label="Môn học" className="input !w-auto" value={subjectId} onChange={(e) => setSubjectId(Number(e.target.value) || '')}>
            <option value="">-- Chọn môn --</option>
            {subjects.data?.map((s) => (
              <option key={s.subject_id} value={s.subject_id}>
                {s.code} - {s.name}
              </option>
            ))}
          </select>
        )}
      </div>

      {needSubject ? (
        <EmptyState>Chọn môn học để xem xếp hạng.</EmptyState>
      ) : (
        <input className="input" placeholder="Tìm người trong bảng xếp hạng" aria-label="Tìm người trong bảng xếp hạng" value={kw} onChange={(e) => setKw(e.target.value)} />
      )}
      {!needSubject && q.isPending && <CardSkeleton />}
      {q.isError && <ErrorBox error={q.error} onRetry={() => q.refetch()} />}
      {found.isError && <ErrorBox error={found.error} onRetry={() => found.refetch()} />}
      {!!search && found.isSuccess && entries.length === 0 && <EmptyState>Không tìm thấy ai tên “{search}”.</EmptyState>}
      {q.isSuccess && (
        <>
          {q.data.my_rank && !search && (
            <div className="card flex items-center gap-3 border-primary bg-primary/5">
              <span className="w-8 text-center font-bold text-primary">{q.data.my_rank.rank > 0 ? `#${q.data.my_rank.rank}` : '–'}</span>
              <Avatar src={q.data.my_rank.avatar_url} frame={q.data.my_rank.frame_url} name={q.data.my_rank.full_name} size={36} />
              <div className="flex-1">
                <div className="font-semibold text-sm">{q.data.my_rank.full_name} (bạn)</div>
                <div className="text-xs text-textMuted">{q.data.my_rank.rank > 0 ? `Top ${q.data.my_rank.top_percent}% · ${q.data.my_rank.total_participants} người` : 'Chưa có hạng. Trả lời câu hỏi để tích điểm.'}</div>
              </div>
              <span className="font-semibold tabular-nums">{q.data.my_rank.total_points} điểm</span>
            </div>
          )}
          <div className="card !p-0 divide-y divide-border">
            {entries.map((e) => (
              <Link
                key={e.user_id}
                to={`/users/${e.user_id}`}
                className={`flex items-center gap-3 px-4 py-2.5 hover:bg-hoverBg/60 ${e.is_current_user ? 'bg-primary/5' : ''}`}
              >
                <span className={`w-8 flex justify-center font-bold ${e.rank <= 3 ? MEDAL_CLASS[e.rank - 1] : 'text-textMuted'}`}>
                  {e.rank <= 3 ? <Medal size={20} /> : `#${e.rank}`}
                </span>
                <Avatar src={e.avatar_url} frame={e.frame_url} name={e.full_name} size={36} />
                <div className="flex-1 min-w-0">
                  <div className="font-semibold text-sm truncate">{e.full_name}</div>
                  <div className="text-xs text-textMuted">{e.user_code}</div>
                </div>
                <span className="font-semibold tabular-nums">{e.total_points} điểm</span>
              </Link>
            ))}
          </div>
        </>
      )}
    </>
  )
}

function MyReportsTab() {
  const [page, setPage] = useState(0)
  const q = useQuery({ queryKey: ['my-error-reports', page], queryFn: () => gameApi.myErrorReports(page) })
  if (q.isPending) return <CardSkeleton />
  if (q.isError) return <ErrorBox error={q.error} onRetry={() => q.refetch()} />
  if (q.data.items.length === 0 && page === 0) return <EmptyState>Bạn chưa báo lỗi câu hỏi nào.</EmptyState>
  return (
    <>
      {q.data.items.map((r) => (
        <div key={r.question_id} className="card space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-textMuted">{r.subject_name} · {timeAgo(r.submitted_at)}</span>
            <Badge tone={r.reviewed ? 'primary' : undefined}>{r.reviewed ? 'Đã xử lý' : 'Chờ xử lý'}</Badge>
          </div>
          <Link to={`/sessions/${r.session_id}/practice`} className="block text-sm font-medium hover:underline [overflow-wrap:anywhere]">{r.content}</Link>
          <p className="text-sm text-textMuted [overflow-wrap:anywhere]">Bạn báo: {r.description}</p>
        </div>
      ))}
      {(page > 0 || q.data.has_more) && (
        <div className="flex justify-between">
          <button className="btn-ghost" disabled={page === 0} onClick={() => setPage(page - 1)}>Trang trước</button>
          <button className="btn-ghost" disabled={!q.data.has_more} onClick={() => setPage(page + 1)}>Trang sau</button>
        </div>
      )}
    </>
  )
}

function PredictionsTab() {
  const q = useQuery({ queryKey: ['my-predictions'], queryFn: () => gameApi.myPredictions(null, 50) })
  if (q.isPending) return <CardSkeleton />
  if (q.isError) return <ErrorBox error={q.error} onRetry={() => q.refetch()} />
  const list = q.data.contents ?? []
  if (list.length === 0) return <EmptyState>Bạn chưa có lượt dự đoán nào.</EmptyState>
  return (
    <>
      {list.map((p) => (
        <div key={p.prediction_id} className="card flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="font-semibold text-sm">{GAME_LABELS[p.game_type] ?? 'Minigame'}</div>
            <div className="text-xs text-textMuted">
              {TARGET_LABELS[p.target_type] ?? 'Mục'} số {p.target_id} · {timeAgo(p.created_at)}
            </div>
          </div>
          <Badge tone={p.status === 'PENDING' ? 'muted' : p.is_correct ? 'success' : 'danger'}>
            {p.status === 'PENDING' ? 'Chờ kết quả' : p.is_correct ? 'Đúng' : 'Sai'}
          </Badge>
        </div>
      ))}
    </>
  )
}

function BadgesTab() {
  // Catalog đầy đủ (GET /badges) + đánh dấu huy hiệu đã đạt
  const all = useQuery({ queryKey: ['badges-all'], queryFn: badgeApi.all })
  const mine = useQuery({ queryKey: ['my-badges'], queryFn: badgeApi.me })
  if (all.isPending || mine.isPending) return <CardSkeleton />
  if (all.isError) return <ErrorBox error={all.error} onRetry={() => all.refetch()} />
  const earned = new Set((mine.data ?? []).map((b) => b.badge_id))
  const list = all.data ?? []
  if (list.length === 0) return <EmptyState>Chưa có huy hiệu nào trong hệ thống.</EmptyState>
  const TIER_TONE = { BRONZE: 'muted', SILVER: 'muted', GOLD: 'primary', PLATINUM: 'primary' } as const
  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
      {list.map((b) => {
        const got = b.earned ?? earned.has(b.badge_id)
        return (
          <div key={b.badge_id} className={`card text-center space-y-1 ${got ? '' : 'opacity-60'}`}>
            {b.icon_url ? <img src={resolveMediaUrl(b.icon_url) ?? ''} alt="" className="w-14 h-14 mx-auto" /> : <Medal size={56} className="mx-auto text-primary" />}
            <div className="font-semibold text-sm">{b.name}</div>
            <Badge tone={got ? (TIER_TONE[b.badge_tier] ?? 'muted') : 'muted'}>
              {got ? TIER_LABELS[b.badge_tier] ?? b.badge_tier : 'Chưa đạt'}
            </Badge>
            <div className="text-xs text-textMuted">{b.description}</div>
            {b.holders_count != null && <div className="text-[11px] text-textMuted">{b.holders_count} người đạt</div>}
          </div>
        )
      })}
    </div>
  )
}

export default function GamesPage() {
  const role = useAuthStore((s) => s.user?.role)
  const isLecturer = role === 'LECTURER' || role === 'ADMIN'
  const tabs = isLecturer ? LECTURER_TABS : TABS
  const [params, setParams] = useSearchParams()
  const wanted = params.get('tab')
  const tab = tabs.some((t) => t.key === wanted) ? wanted! : isLecturer ? 'organize' : 'leaderboard'
  const setTab = (key: string) => setParams({ tab: key }, { replace: true })
  const qc = useQueryClient()
  const checkInStatus = useQuery({ queryKey: ['checkin'], queryFn: gameApi.checkInStatus })
  const checkIn = useMutation({
    mutationFn: gameApi.checkIn,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['checkin'] })
      qc.invalidateQueries({ queryKey: ['shop'] })
    },
    onError: (e: Error) => {
      toast(e.message, 'error')
      qc.invalidateQueries({ queryKey: ['checkin'] })
    },
  })

  return (
    <>
      <PageHeader title="Xếp hạng & minigame" desc={isLecturer ? 'Mời sinh viên chơi, xử lý báo lỗi và theo dõi xếp hạng.' : 'Điểm danh, dự đoán và tích điểm theo học kỳ.'} />

      {checkInStatus.isSuccess && (
        <div className="card flex items-center justify-between">
          <div className="text-sm">
            <b>Điểm danh hằng ngày</b>
            <div className="text-xs text-textMuted">Chuỗi hiện tại: {checkInStatus.data.current_streak} ngày</div>
          </div>
          {checkInStatus.data.has_checked_in_today ? (
            <span className="text-success text-sm flex items-center gap-1"><CheckCircle2 size={16} /> Đã điểm danh</span>
          ) : (
            <button className="btn-primary" onClick={() => checkIn.mutate()} disabled={checkIn.isPending}>
              {checkIn.isPending ? '...' : 'Điểm danh'}
            </button>
          )}
        </div>
      )}
      {checkIn.isSuccess && (
        <div className="card text-sm text-success flex items-center gap-2">
          <PartyPopper size={16} className="shrink-0" />
          {checkIn.data.message || `+${checkIn.data.coin_earned} xu`} — số dư {checkIn.data.current_coin_balance} xu
        </div>
      )}

      <Tabs tabs={tabs} active={tab} onChange={setTab} />
      {tab === 'organize' && <OrganizeGames />}
      {tab === 'reports' && <ErrorReports />}
      {tab === 'play' && <PlayTab key={params.toString()} />}
      {tab === 'leaderboard' && <LeaderboardTab />}
      {tab === 'predictions' && <PredictionsTab />}
      {tab === 'my-reports' && <MyReportsTab />}
      {tab === 'badges' && <BadgesTab />}
    </>
  )
}
