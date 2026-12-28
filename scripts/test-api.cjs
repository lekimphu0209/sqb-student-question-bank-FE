#!/usr/bin/env node
// Bộ kiểm thử API SQB: trường hợp đúng, sai quyền, dữ liệu không hợp lệ, và tự ghi nhận lỗi backend.
//
// Cách chạy (Node 18+):
//   node scripts/test-api.cjs                 kiểm phần không cần đăng nhập + phần có token
//   node scripts/test-api.cjs --write         thêm luồng GHI DỮ LIỆU THẬT (đề xuất -> duyệt -> chốt -> chấm điểm)
//
// Token (không ghi mật khẩu vào repo):
//   Giảng viên: node scripts/get-token.cjs 01  (đọc SQB_PASSWORD) -> .test-token.json
//   Sinh viên:  biến SQB_STUDENT_TOKEN;  hoặc giảng viên: SQB_LECTURER_TOKEN
//
// Kết quả: docs/test-results.md. Mã thoát 1 nếu có ca không đạt.
const fs = require('fs')
const path = require('path')

const BASE = process.env.SQB_API || 'https://hieudv.id.vn/api/v1'
const WRITE = process.argv.includes('--write')
const NONE = 999999999 // id không tồn tại
const OUT = path.join(__dirname, '..', 'docs', 'test-results.md')

function savedToken() {
  try {
    return JSON.parse(fs.readFileSync(path.join(__dirname, '..', '.test-token.json'), 'utf8'))
  } catch {
    return null
  }
}
const saved = savedToken()
const token = {
  lecturer: process.env.SQB_LECTURER_TOKEN || (saved?.role === 'LECTURER' ? saved.access_token : ''),
  student: process.env.SQB_STUDENT_TOKEN || (saved?.role === 'STUDENT' ? saved.access_token : ''),
}

async function call(method, url, { as, body, raw } = {}) {
  const t0 = Date.now()
  const headers = {}
  if (body !== undefined || raw !== undefined) headers['Content-Type'] = 'application/json'
  if (as === 'bad') headers.Authorization = 'Bearer abc.def.ghi'
  else if (as) headers.Authorization = `Bearer ${token[as]}`
  try {
    const r = await fetch(BASE + url, { method, headers, body: raw ?? (body === undefined ? undefined : JSON.stringify(body)), signal: AbortSignal.timeout(20000) })
    const text = await r.text()
    let json = null
    try { json = JSON.parse(text) } catch { /* không phải JSON */ }
    return { http: r.status, code: json?.code != null ? String(json.code) : null, message: json?.message ?? '', data: json?.data, ms: Date.now() - t0 }
  } catch (e) {
    return { http: 0, code: null, message: e.message, ms: Date.now() - t0 }
  }
}

const isOk = (r) => r.http >= 200 && r.http < 300 && r.code === '1000'
const results = []
function record(group, name, req, r, pass, expect) {
  // Lỗi 5xx, mất kết nối, hoặc phản hồi không đúng khuôn {code,message,data} luôn là lỗi backend
  const backend = r.http === 0 || r.http >= 500 || r.code === null || r.code === '9999'
  results.push({ group, name, req, ...r, data: undefined, pass: pass && !backend, expect, backend })
}

// expect: 'ok' | [mã HTTP chấp nhận] — ca thất bại phải bị từ chối, không được trả mã 1000
const T = (group, name, method, url, expect, opt = {}) => ({ group, name, method, url, expect, opt })
async function run(t) {
  const r = await call(t.method, t.url, t.opt)
  const pass = t.expect === 'ok' ? isOk(r) && (!t.opt.check || t.opt.check(r.data)) : t.expect.includes(r.http) && r.code !== '1000'
  record(t.group, t.name, `${t.method} ${t.url}`, r, pass, t.expect === 'ok' ? '2xx / 1000' : `HTTP ${t.expect.join(' hoặc ')}`)
  return r
}
async function pool(list, n = 4) {
  const q = [...list]
  await Promise.all(Array.from({ length: n }, async () => { while (q.length) await run(q.shift()) }))
}

const ANON = 'Chưa đăng nhập'
const publicTests = [
  T(ANON, 'Token sai định dạng bị từ chối', 'GET', '/users/me', [401], { as: 'bad' }),
  ...[['Hồ sơ', '/users/me'], ['Bảng tin', '/activity-feeds'], ['Phiên chờ duyệt', '/lecturer/sessions/reviewable'], ['Xếp hạng', '/games/leaderboard'], ['Hội thoại', '/conversations'], ['Kho luyện tập', '/sessions/practice-catalog']]
    .map(([n, u]) => T(ANON, `${n}: thiếu token bị từ chối`, 'GET', u, [401])),
  T(ANON, 'Đề xuất câu hỏi khi chưa đăng nhập', 'POST', '/sessions/propose', [401], { body: {} }),
  T(ANON, 'Duyệt câu hỏi khi chưa đăng nhập', 'POST', '/lecturer/sessions/approve', [401], { body: { question_ids: [NONE] } }),
  T('Đăng nhập', 'Email không tồn tại', 'POST', '/auth/login', [400, 401, 404], { body: { email: 'khong-ton-tai-kiem-thu@example.com', password: 'sai-mat-khau', device_id: 'test-script', platform: 'WEB' } }),
  T('Đăng nhập', 'Bỏ trống email và mật khẩu', 'POST', '/auth/login', [400, 422], { body: { email: '', password: '', device_id: 'test-script', platform: 'WEB' } }),
  T('Đăng nhập', 'Email sai định dạng', 'POST', '/auth/login', [400, 401, 422], { body: { email: 'khong-phai-email', password: 'x', device_id: 'test-script', platform: 'WEB' } }),
  T('Đăng nhập', 'Body không phải JSON', 'POST', '/auth/login', [400], { raw: '{hong' }),
  T('Đăng nhập', 'Sai phương thức HTTP', 'GET', '/auth/login', [401, 404, 405]),
]

function commonTests(as) {
  const G = as === 'lecturer' ? 'Giảng viên' : 'Sinh viên'
  const bad = `${G}: dữ liệu không hợp lệ`
  return [
    ...[['Hồ sơ của tôi', '/users/me'], ['Bảng tin', '/activity-feeds?limit=5'], ['Bài viết của tôi', '/posts/me?limit=5'], ['Môn học', '/subjects'],
      ['Kho luyện tập', '/sessions/practice-catalog?limit=5'], ['Phiên của tôi', '/sessions/my-submissions?limit=5'], ['Xếp hạng học kỳ', '/games/leaderboard?period=SEMESTER&limit=5'],
      ['Dự đoán của tôi', '/games/my-predictions?limit=5'], ['Trạng thái điểm danh', '/games/check-in'], ['Huy hiệu', '/badges'], ['Thông báo', '/notifications?limit=5'],
      ['Hội thoại', '/conversations?limit=5'], ['Bạn bè', '/friendships?limit=5'], ['Cửa hàng', '/cosmetics/shop']].map(([n, u]) => T(G, n, 'GET', u, 'ok', { as })),
    T(bad, 'Bài viết không tồn tại', 'GET', `/posts/${NONE}`, [404], { as }),
    T(bad, 'Người dùng không tồn tại', 'GET', `/users/${NONE}`, [404], { as }),
    T(bad, 'ID bài viết là chữ', 'GET', '/posts/abc', [400, 404], { as }),
    T(bad, 'Đăng bài thiếu visibility', 'POST', '/posts', [400], { as, body: { content: 'Kiểm thử thiếu trường' } }),
    T(bad, 'Thả cảm xúc loại không hỗ trợ (HAHA)', 'POST', '/react', [400], { as, body: { target_type: 'POST', target_id: NONE, reaction_type: 'HAHA' } }),
    T(bad, 'Thả cảm xúc vào bài không tồn tại', 'POST', '/react', [404], { as, body: { target_type: 'POST', target_id: NONE, reaction_type: 'LOVE' } }),
    T(bad, 'Đề xuất phiên không có câu hỏi', 'POST', '/sessions/propose', [400, 403], { as, body: { title: '', questions: [] } }),
    T(bad, 'Chấm câu hỏi vượt thang (9)', 'POST', `/questions/${NONE}/rate`, [400], { as, body: { rating: 9 } }),
    T(bad, 'Chấm câu hỏi điểm âm', 'POST', `/questions/${NONE}/rate`, [400], { as, body: { rating: -1 } }),
    T(bad, 'Chấm câu hỏi thiếu điểm', 'POST', `/questions/${NONE}/rate`, [400], { as, body: {} }),
    T(bad, 'Chấm câu hỏi không tồn tại', 'POST', `/questions/${NONE}/rate`, [404], { as, body: { rating: 3 } }),
    T(bad, 'Báo lỗi không có mô tả', 'PUT', `/questions/${NONE}/report`, [400], { as, body: { description: '' } }),
    T(bad, 'Game 1: số dự đoán bằng 0', 'POST', '/games/prediction/participants', [400], { as, body: { course_class_id: NONE, predicted_count: 0 } }),
    T(bad, 'Game 1: lớp không tồn tại', 'POST', '/games/prediction/participants', [403, 404, 409], { as, body: { course_class_id: NONE, predicted_count: 5 } }),
    T(bad, 'Game 2: phiên không tồn tại', 'POST', '/games/prediction/approved-questions', [403, 404], { as, body: { session_id: NONE, predicted_llm_count: 1, predicted_human_count: 1 } }),
    T(bad, 'Game 4: quy mô âm', 'POST', '/games/prediction/bank-size', [400], { as, body: { subject_id: NONE, predicted_bank_size: -5 } }),
    T(bad, 'Game 4: môn không tồn tại', 'POST', '/games/prediction/bank-size', [404], { as, body: { subject_id: NONE, predicted_bank_size: 5 } }),
    T(bad, 'Game 6: phiên không tồn tại', 'POST', '/games/prediction/submit', [400, 404], { as, body: { minigame_session_id: NONE, selected_llm_question_ids: [1] } }),
    T(`${G}: phân quyền`, 'Không gọi được API quản trị', 'GET', '/admin/reports', [403], { as }),
  ]
}

const studentOnly = [
  ['Phiên chờ duyệt', 'GET', '/lecturer/sessions/reviewable'], ['Lớp phụ trách', 'GET', '/lecturer/course-classes/my-classes'], ['Đề thi', 'GET', '/lecturer/exams/my-exams'],
  ['Danh sách báo lỗi', 'GET', '/games/error-reports'], ['Duyệt câu hỏi', 'POST', '/lecturer/sessions/approve', { question_ids: [NONE] }],
  ['Chốt phiên', 'POST', `/lecturer/sessions/${NONE}/complete-review`],
].map(([n, m, u, body]) => T('Sinh viên: phân quyền', `${n}: sinh viên bị từ chối`, m, u, [403], { as: 'student', body }))

const L = { as: 'lecturer' }
const LB = 'Giảng viên: dữ liệu không hợp lệ'
const lecturerOnly = [
  T('Giảng viên', 'Phiên chờ duyệt', 'GET', '/lecturer/sessions/reviewable?limit=5', 'ok', { ...L, check: (d) => Array.isArray(d?.items) }),
  T('Giảng viên', 'Lớp phụ trách', 'GET', '/lecturer/course-classes/my-classes', 'ok', { ...L, check: Array.isArray }),
  T('Giảng viên', 'Danh sách giảng viên', 'GET', '/lecturer/course-classes/lecturers', 'ok', L),
  T('Giảng viên', 'Đề thi của tôi', 'GET', '/lecturer/exams/my-exams?limit=5', 'ok', L),
  T('Giảng viên', 'Báo lỗi chờ xử lý (Game 5)', 'GET', '/games/error-reports?status=PENDING', 'ok', { ...L, check: (d) => Array.isArray(d?.items) }),
  T('Giảng viên', 'Đếm báo lỗi', 'GET', '/games/error-reports/counts', 'ok', L),
  T(LB, 'Duyệt danh sách rỗng', 'POST', '/lecturer/sessions/approve', [400], { ...L, body: { question_ids: [] } }),
  T(LB, 'Duyệt câu không tồn tại', 'POST', '/lecturer/sessions/approve', [400, 403, 404], { ...L, body: { question_ids: [NONE] } }),
  T(LB, 'Từ chối danh sách rỗng', 'POST', '/lecturer/sessions/reject', [400], { ...L, body: { question_ids: [], reason: 'x' } }),
  T(LB, 'Từ chối với mã lý do lạ', 'POST', '/lecturer/sessions/reject', [400], { ...L, body: { question_ids: [NONE], rejection_code: 'KHONG_CO' } }),
  T(LB, 'Xem phiên không tồn tại', 'GET', `/lecturer/sessions/${NONE}`, [403, 404], L),
  T(LB, 'Chốt phiên không tồn tại', 'POST', `/lecturer/sessions/${NONE}/complete-review`, [403, 404], L),
  T(LB, 'Sửa câu không tồn tại', 'PUT', `/lecturer/questions/${NONE}`, [403, 404], { ...L, body: { content: 'x' } }),
  T(LB, 'Tạo đề thiếu môn và lớp', 'POST', '/lecturer/exams/generate', [400], { ...L, body: {} }),
  T(LB, 'Xem đề không tồn tại', 'GET', `/lecturer/exams/${NONE}`, [400, 403, 404], L),
  T(LB, 'Gán sinh viên vào lớp không tồn tại', 'POST', `/lecturer/course-classes/${NONE}/students`, [403, 404], { ...L, body: { student_codes: ['00000000'] } }),
  T(LB, 'Ghi lời khen rỗng', 'PUT', `/posts/${NONE}/lecturer-notes`, [400], { ...L, body: { content: '' } }),
  T(LB, 'Ghi lời khen lên bài không tồn tại', 'PUT', `/posts/${NONE}/lecturer-notes`, [404], { ...L, body: { content: 'Tốt' } }),
  T(LB, 'Xử lý báo lỗi thiếu mã phiếu', 'POST', `/games/error-reports/${NONE}/review`, [400], { ...L, body: { confirmed: true } }),
  T(LB, 'Nhờ AI sửa mà không có yêu cầu', 'POST', `/questions/${NONE}/ai-refine`, [400], { ...L, body: {} }),
]

// Các API đọc phụ thuộc dữ liệu có sẵn của giảng viên. Không mở phiên chờ duyệt, vì GET đó đổi trạng thái phiên.
async function lecturerDetails() {
  const classes = (await call('GET', '/lecturer/course-classes/my-classes', L)).data
  const c = Array.isArray(classes) ? classes[0] : null
  if (!c) return
  await pool([
    T('Giảng viên', 'Chi tiết lớp', 'GET', `/lecturer/course-classes/${c.course_class_id}`, 'ok', L),
    T('Giảng viên', 'Sinh viên trong lớp', 'GET', `/lecturer/course-classes/${c.course_class_id}/students`, 'ok', L),
    T('Giảng viên', 'Điểm theo môn (trang Thưởng điểm)', 'GET', `/games/leaderboard?period=SUBJECT&subject_id=${c.subject_id}&limit=50`, 'ok', L),
    T('Giảng viên', 'Thống kê ngân hàng câu hỏi', 'GET', `/lecturer/exams/question-bank/${c.subject_id}/summary`, 'ok', L),
    T('Giảng viên', 'Chủ đề của môn', 'GET', `/lecturer/subjects/${c.subject_id}/topics`, 'ok', L),
  ])
}

// Luồng nghiệp vụ đầy đủ, CÓ GHI DỮ LIỆU THẬT. Phiên đã chốt không xoá được.
async function writeFlow() {
  const G = 'Luồng đầy đủ (ghi dữ liệu)'
  const S = { as: 'student' }
  const mine = (await call('GET', '/lecturer/course-classes/my-classes', L)).data ?? []
  const enrolled = (await call('GET', '/sessions/my-enrolled-course-classes', S)).data ?? []
  const cls = enrolled.find((e) => mine.some((m) => m.course_class_id === e.course_class_id))
  if (!cls) {
    console.log('Bỏ qua luồng ghi: sinh viên không học lớp nào của giảng viên này.')
    return false
  }
  const stamp = new Date().toISOString().slice(0, 16)
  const mk = (i) => ({
    content: `[Kiểm thử ${stamp}] Câu ${i}: ${i * 7} + ${i * 5} bằng bao nhiêu?`, llm_generated: false, confidence: 3, difficulty: 'EASY', explanation: 'Phép cộng.',
    options: [{ key: 'A', text: String(i * 12), is_correct: true }, { key: 'B', text: String(i * 12 + 1), is_correct: false }],
  })
  const step = (name, m, u, e, o) => run(T(G, name, m, u, e, o))
  const created = await step('Sinh viên đề xuất 3 câu hỏi', 'POST', '/sessions/propose', 'ok', { ...S, body: { title: `Kiểm thử tự động ${stamp}`, course_class_id: cls.course_class_id, questions: [11, 12, 13].map(mk) } })
  const sid = created.data?.session_id
  if (!sid) return true
  const detail = await step('Giảng viên mở phiên', 'GET', `/lecturer/sessions/${sid}`, 'ok', L)
  const ids = (detail.data?.items ?? []).map((q) => q.question_id)
  if (ids.length < 3) return true
  await step('Chấm điểm khi phiên chưa chốt bị từ chối', 'POST', `/questions/${ids[0]}/rate`, [403], { ...L, body: { rating: 3 } })
  await step('Giảng viên sửa độ khó', 'PUT', `/lecturer/questions/${ids[0]}`, 'ok', { ...L, body: { difficulty: 'MEDIUM' } })
  await step('Đưa 2 câu vào ngân hàng', 'POST', '/lecturer/sessions/approve', 'ok', { ...L, body: { question_ids: ids.slice(0, 2) } })
  await step('Từ chối 1 câu', 'POST', '/lecturer/sessions/reject', 'ok', { ...L, body: { question_ids: ids.slice(2), rejection_code: 'LOW_QUALITY', reason: 'Kiểm thử' } })
  await step('Chốt phiên, hệ thống thưởng điểm', 'POST', `/lecturer/sessions/${sid}/complete-review`, 'ok', L)
  await step('Đổi quyết định sau khi chốt bị từ chối', 'POST', '/lecturer/sessions/approve', [409], { ...L, body: { question_ids: ids.slice(2) } })
  await step('Giảng viên chấm 4/5 sao', 'POST', `/questions/${ids[0]}/rate`, 'ok', { ...L, body: { rating: 3, comment: 'Kiểm thử chấm điểm' } })
  await step('Sinh viên thấy kết quả duyệt', 'GET', `/sessions/my-submissions/${sid}`, 'ok', { ...S, check: (d) => d?.status === 'RESOLVED' && d.questions.filter((q) => q.status === 'APPROVED').length === 2 })
  return true
}

const cell = (s) => String(s ?? '').replace(/\|/g, '\\|').replace(/\s+/g, ' ').slice(0, 160)
function report(skipped) {
  const pass = results.filter((r) => r.pass).length
  const groups = [...new Set(results.map((r) => r.group))]
  const bugs = results.filter((r) => !r.pass)
  const lines = [
    '# Kết quả kiểm thử API', '', `Chạy lúc ${new Date().toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })} bằng \`node scripts/test-api.cjs${WRITE ? ' --write' : ''}\`. Backend: \`${BASE}\`.`, '',
    `**${pass}/${results.length} ca đạt.**`, '', ...skipped.map((s) => `- Chưa chạy: ${s}`), skipped.length ? '' : null,
    '## Ca không đạt', '',
    ...(bugs.length ? ['| Ca kiểm | API | Mong đợi | Thực tế | Loại |', '|---|---|---|---|---|',
      ...bugs.map((r) => `| ${cell(r.name)} | \`${cell(r.req)}\` | ${r.expect} | ${r.http} / ${r.code ?? 'không đúng khuôn'}: ${cell(r.message)} | ${r.backend ? 'Lỗi backend' : 'Khác tài liệu'} |`)] : ['Không có.']), '',
    ...groups.flatMap((g) => [`## ${g}`, '', '| Kết quả | Ca kiểm | API | Mong đợi | Thực tế | ms |', '|---|---|---|---|---|---|',
      ...results.filter((r) => r.group === g).map((r) => `| ${r.pass ? 'Đạt' : '**Không đạt**'} | ${cell(r.name)} | \`${cell(r.req)}\` | ${r.expect} | ${r.http} / ${r.code ?? '-'} | ${r.ms} |`), '']),
  ].filter((l) => l !== null)
  fs.writeFileSync(OUT, lines.join('\n'))
  for (const g of groups) {
    const rs = results.filter((r) => r.group === g)
    console.log(`${rs.filter((r) => r.pass).length}/${rs.length}  ${g}`)
  }
  for (const b of bugs) console.log(`KHÔNG ĐẠT  ${b.name} [${b.req}] mong ${b.expect}, nhận ${b.http}/${b.code} ${cell(b.message)}`)
  console.log(`\n${pass}/${results.length} ca đạt. Báo cáo: docs/test-results.md`)
  return bugs.length
}

;(async () => {
  const skipped = []
  await pool(publicTests)
  const ready = {}
  for (const as of ['student', 'lecturer']) {
    const label = as === 'lecturer' ? 'giảng viên' : 'sinh viên'
    const me = token[as] ? await call('GET', '/users/me', { as }) : null
    ready[as] = !!me && isOk(me)
    if (!ready[as]) {
      skipped.push(`phần ${label} (${token[as] ? 'token hết hạn hoặc sai' : 'chưa có token'})`)
      continue
    }
    await pool([...commonTests(as), ...(as === 'lecturer' ? lecturerOnly : studentOnly)])
    if (as === 'lecturer') await lecturerDetails()
  }
  if (!WRITE) skipped.push('luồng ghi dữ liệu thật (cần --write)')
  else if (!ready.student || !ready.lecturer) skipped.push('luồng ghi dữ liệu thật (cần token của cả sinh viên và giảng viên)')
  else if (!(await writeFlow())) skipped.push('luồng ghi dữ liệu thật (sinh viên không thuộc lớp của giảng viên)')
  for (const s of skipped) console.log(`CHƯA CHẠY  ${s}`)
  process.exitCode = report(skipped) ? 1 : 0
})()
