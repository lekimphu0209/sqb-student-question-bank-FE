#!/usr/bin/env node
// Demo phần sinh viên trên máy chủ thật: chạy từng bước, in Đạt / Hỏng, tự xoá dữ liệu đã tạo.
//
//   node scripts/demo-sinh-vien.cjs <nick>     hỏi mật khẩu (không hiện lên màn hình) rồi chạy hết
//
// <nick> là phần trước @sis.hust.edu.vn, hoặc cả địa chỉ email. Bỏ trống thì script sẽ hỏi.
//
// Tuỳ chọn:
//   --tung-phan     dừng sau mỗi phần, bấm Enter để đi tiếp
//   --giu-phien     không rút phiên đề xuất, để giảng viên duyệt tiếp trên web
//   --lop=171150    gửi đề xuất vào lớp khác (mặc định 171000)
//
// Bài viết thử để chế độ "chỉ mình tôi". Kết quả ghi vào docs/demo-results.md.
// Mã thoát: 0 nếu mọi bước đạt, 1 nếu có bước hỏng hoặc không đăng nhập được.
const fs = require('fs')
const path = require('path')

const BASE = process.env.SQB_API || 'https://hieudv.id.vn/api/v1'
const OUT = process.env.SQB_DEMO_OUT || path.join(__dirname, '..', 'docs', 'demo-results.md')
const NONE = 999999999 // mã không tồn tại

// ---------- Các bước ----------
// step(tên, method, đường dẫn, mong đợi, { body, as, check }): mong đợi là 'ok' hoặc 'HTTP/mã nghiệp vụ'.
// check nhận data, trả true nếu dữ liệu đúng.
async function flow({ keep, classCode, n }) {
  const undo = [] // các đường dẫn phải DELETE nếu dừng giữa chừng
  const done = (p) => undo.splice(undo.indexOf(p), 1)

  try {
    await group('Bài viết và tương tác')
    const post = await step('Đăng bài, chỉ mình tôi thấy', 'POST', '/posts', 'ok', {
      body: { content: 'Demo SQB', visibility: 'ONLY_ME', post_type: 'SOCIAL_POST' },
      check: (d) => d.post_id > 0 && d.visibility === 'ONLY_ME',
    })
    const id = post.data?.post_id
    if (id) {
      const p = `/posts/${id}`
      undo.push(p)
      const react = (reaction_type) => ({ target_type: 'POST', target_id: id, reaction_type })
      await step('Thả cảm xúc Yêu thích', 'POST', '/react', 'ok', { body: react('LOVE'), check: (d) => d.my_reaction === 'LOVE' && d.total_count === 1 })
      await step('Đổi sang Ngạc nhiên, vẫn tính một lượt', 'POST', '/react', 'ok', { body: react('WOW'), check: (d) => d.my_reaction === 'WOW' && d.total_count === 1 })
      await step('Bấm lại cùng loại thì gỡ', 'POST', '/react', 'ok', { body: react('WOW'), check: (d) => d.my_reaction == null && d.total_count === 0 })
      const cmt = await step('Bình luận', 'POST', '/comments', 'ok', { body: { target_type: 'POST', target_id: id, content: 'Bình luận demo' }, check: (d) => d.content === 'Bình luận demo' })
      const cid = cmt.data?.comment_id
      if (cid) await step('Sửa bình luận', 'PUT', `/comments/${cid}`, 'ok', { body: { content: 'Bình luận đã sửa' }, check: (d) => d.content === 'Bình luận đã sửa' })
      await step('Sửa bài viết', 'PUT', p, 'ok', { body: { content: 'Demo SQB đã sửa', visibility: 'ONLY_ME' } })
      await step('Đọc lại: nội dung mới, 1 bình luận', 'GET', p, 'ok', { check: (d) => d.content === 'Demo SQB đã sửa' && d.comment_count === 1 })
      const del = await step('Xoá bài viết', 'DELETE', p, 'ok')
      if (del.pass) {
        done(p)
        await step('Đọc lại: bài không còn', 'GET', p, '404/2009')
      }
    } else skip('Không đăng được bài nên bỏ qua các bước cảm xúc, bình luận, sửa, xoá')
    const video = await step('Sinh viên đăng video bài giảng', 'POST', '/posts', '403/1009', {
      body: { content: 'Thử quyền', visibility: 'ONLY_ME', post_type: 'LEARNING_VIDEO', subject_id: 2 },
    })
    if (video.data?.post_id) undo.push(`/posts/${video.data.post_id}`)

    await group('Đề xuất câu hỏi')
    const classes = await step('Xem các lớp đang học', 'GET', '/sessions/my-enrolled-course-classes', 'ok', { check: (d) => d.some((c) => c.can_propose) })
    const open = (Array.isArray(classes.data) ? classes.data : []).filter((c) => c.can_propose)
    const cls = open.find((c) => c.class_code === classCode) ?? open[0]
    const q = (content, texts, correct, explanation, difficulty) => ({
      content, explanation, difficulty, llm_generated: false, confidence: 3,
      options: texts.map((text, i) => ({ key: 'ABCD'[i], text: String(text), is_correct: i === correct })),
    })
    const questions = [
      q(`Trong JavaScript, biểu thức ${n[0]} % 7 cho kết quả nào?`, [(n[0] % 7) + 1, n[0] % 7, (n[0] % 7) + 3], 1, 'Toán tử % lấy phần dư của phép chia.', 'EASY'),
      q(`Khi 1rem bằng 16px thì ${n[1]}rem bằng bao nhiêu px?`, [n[1] * 16, n[1] * 10, n[1] + 16], 0, 'Lấy số rem nhân với 16.', 'EASY'),
      q(`Mảng có ${n[2]} phần tử thì chỉ số của phần tử cuối là bao nhiêu?`, [n[2], n[2] + 1, n[2] - 1], 2, 'Chỉ số mảng bắt đầu từ 0.', 'MEDIUM'),
    ]
    if (cls) {
      const short = await step('Gửi phiên chỉ có 2 câu', 'POST', '/sessions/propose', '400/1002', { body: { title: 'Phiên thiếu câu', course_class_id: cls.course_class_id, questions: questions.slice(0, 2) } })
      if (short.data?.session_id) undo.push(`/sessions/my-submissions/${short.data.session_id}`)
      const badClass = await step('Gửi vào lớp không tồn tại', 'POST', '/sessions/propose', '404/2011', { body: { title: 'Sai lớp', course_class_id: NONE, questions } })
      if (badClass.data?.session_id) undo.push(`/sessions/my-submissions/${badClass.data.session_id}`)
      const made = await step(`Gửi phiên 3 câu vào lớp ${cls.class_code}`, 'POST', '/sessions/propose', 'ok', {
        body: { title: 'Demo test script', course_class_id: cls.course_class_id, questions },
        check: (d) => d.session_id > 0 && d.question_count === 3 && d.status === 'PENDING',
      })
      const sid = made.data?.session_id
      if (sid) {
        const p = `/sessions/my-submissions/${sid}`
        undo.push(p)
        const mine = await step('Phiên có trong danh sách của tôi', 'GET', '/sessions/my-submissions?limit=10', 'ok', { check: (d) => d.contents.some((s) => s.session_id === sid) })
        await step('Đổi tiêu đề phiên', 'PUT', p, 'ok', { body: { title: 'Demo test script (đã sửa)' } })
        await step('Đọc lại: tiêu đề mới, đủ 3 câu', 'GET', p, 'ok', { check: (d) => d.title === 'Demo test script (đã sửa)' && d.questions.length === 3 })
        // Gửi lại đúng tiêu đề cũ nên không đổi gì, kể cả khi máy chủ nhầm cho sửa
        const locked = mine.data?.contents?.find((s) => s.status !== 'PENDING')
        if (locked) await step('Sửa phiên giảng viên đã nhận duyệt', 'PUT', `/sessions/my-submissions/${locked.session_id}`, '403/1009', { body: { title: locked.title } })
        if (keep) {
          done(p)
          skip(`Giữ lại phiên ${sid} "Demo test script (đã sửa)" ở lớp ${cls.class_code} để giảng viên duyệt`)
        } else {
          const del = await step('Rút phiên', 'DELETE', p, 'ok')
          if (del.pass) {
            done(p)
            await step('Đọc lại: phiên không còn', 'GET', p, '404/2008')
          }
        }
      } else skip('Không gửi được phiên nên bỏ qua các bước xem, sửa, rút')
    } else skip('Tài khoản không có lớp nào đang mở đề xuất')

    await group('Luyện tập và trò chơi')
    const catalog = await step('Kho luyện tập', 'GET', '/sessions/practice-catalog?limit=10', 'ok', { check: (d) => d.contents.length > 0 })
    const sample = catalog.data?.contents?.[0]
    if (sample) {
      await step('Câu chưa làm thì không lộ đáp án', 'GET', `/sessions/${sample.session_id}/questions`, 'ok', {
        check: (d) => d.questions.length > 0 && d.questions.every((x) => x.my_interaction?.answered || x.options.every((o) => o.is_correct == null)),
      })
    }
    await step('Bảng xếp hạng học kỳ', 'GET', '/games/leaderboard?period=SEMESTER&limit=10', 'ok', { check: (d) => Array.isArray(d.entries) })
    await step('Trạng thái điểm danh hôm nay', 'GET', '/games/check-in', 'ok', { check: (d) => typeof d.has_checked_in_today === 'boolean' })
    await step('Lịch sử dự đoán của tôi', 'GET', '/games/my-predictions?limit=5', 'ok', { check: (d) => Array.isArray(d.contents) })
    await step('Game 1: dự đoán 0 sinh viên', 'POST', '/games/prediction/participants', '400/1002', { body: { course_class_id: NONE, predicted_count: 0 } })
    await step('Game 1: lớp không tồn tại', 'POST', '/games/prediction/participants', '404/2011', { body: { course_class_id: NONE, predicted_count: 5 } })

    await group('Dữ liệu sai và phân quyền')
    await step('Bài viết không tồn tại', 'GET', `/posts/${NONE}`, '404/2009')
    await step('Mã bài viết là chữ', 'GET', '/posts/abc', '400/1003')
    await step('Chấm điểm vượt thang 0-4', 'POST', `/questions/${NONE}/rate`, '400/1002', { body: { rating: 9 } })
    await step('Báo lỗi mà bỏ trống mô tả', 'PUT', `/questions/${NONE}/report`, '400/1002', { body: { description: '' } })
    await step('Cảm xúc không có trong hệ thống', 'POST', '/react', '400/1003', { body: { target_type: 'POST', target_id: NONE, reaction_type: 'HAHA' } })
    await step('Sinh viên xem phiên chờ duyệt', 'GET', '/lecturer/sessions/reviewable', '403/1009')
    await step('Sinh viên tự duyệt câu hỏi', 'POST', '/lecturer/sessions/approve', '403/1009', { body: { question_ids: [NONE] } })
    await step('Sinh viên xem đề thi', 'GET', '/lecturer/exams/my-exams', '403/1009')
  } finally {
    // Chỉ còn việc ở đây khi có bước hỏng hoặc dừng giữa chừng
    for (const p of [...undo].reverse()) await step('Dọn dữ liệu còn sót', 'DELETE', p, 'ok')
  }
}

// ---------- Gọi API ----------
let session = null // { token, email, password }: giữ trong bộ nhớ, không ghi ra tệp

async function request(method, url, { body, token } = {}) {
  const t0 = Date.now()
  const headers = {}
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  if (token) headers.Authorization = `Bearer ${token}`
  try {
    const r = await fetch(BASE + url, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(20000) })
    const json = await r.json().catch(() => null)
    return { http: r.status, code: json?.code != null ? String(json.code) : null, message: json?.message ?? '', data: json?.data, ms: Date.now() - t0 }
  } catch {
    return { http: 0, code: null, message: 'Không kết nối được máy chủ', data: null, ms: Date.now() - t0 }
  }
}

const login = (email, password) =>
  request('POST', '/auth/login', { body: { email, password, device_id: 'demo-test-script', device_name: 'Demo test script', platform: 'WEB' } })

async function call(method, url, { body, as = 'me' } = {}) {
  const token = as === 'me' ? session?.token : as === 'bad' ? 'abc.def.ghi' : undefined
  let r = await request(method, url, { body, token })
  // Token chỉ sống 15 phút: dừng lại nói chuyện giữa các phần quá lâu thì đăng nhập lại một lần
  if (r.http === 401 && as === 'me' && session) {
    const again = await login(session.email, session.password)
    if (again.data?.access_token) {
      session.token = again.data.access_token
      r = await request(method, url, { body, token: session.token })
    }
  }
  return r
}

// ---------- In kết quả ----------
const tty = process.stdout.isTTY
const paint = (c, s) => (tty ? `\x1b[${c}m${s}\x1b[0m` : s)
const rows = []
let groupNo = 0
let stepNo = 0
let title = ''
let pauseBetween = false

async function group(name) {
  if (pauseBetween && groupNo > 0) await ask('\n  Bấm Enter để sang phần tiếp theo...')
  groupNo += 1
  stepNo = 0
  title = `${groupNo}. ${name}`
  console.log(`\n${paint('1', title.toUpperCase())}`)
}

const skip = (why) => console.log(`  ${paint('33', 'GHI CHÚ')}  ${why}`)

async function step(name, method, url, expect, opt = {}) {
  const r = await call(method, url, opt)
  const got = `${r.http}/${r.code ?? '-'}`
  const ok = expect === 'ok' ? r.http >= 200 && r.http < 300 && r.code === '1000' : got === expect
  let right = true
  if (ok && opt.check) {
    try { right = opt.check(r.data) === true } catch { right = false }
  }
  const pass = ok && right
  stepNo += 1
  const no = `${groupNo}.${stepNo}`
  const want = expect === 'ok' ? 'thành công' : expect
  const said = expect === 'ok' && pass ? '' : r.message || 'không có nội dung' // lời báo của máy chủ, chỉ đáng xem khi có lỗi
  rows.push({ title, no, name, req: `${method} ${url.replaceAll(String(NONE), '{không có}')}`, want, got, said, ms: r.ms, pass })
  console.log(`  ${pass ? paint('32', 'ĐẠT ') : paint('31', 'HỎNG')}  ${no.padEnd(5)}${got.padEnd(10)}${String(r.ms).padStart(5)} ms  ${name}  ${paint('90', `${method} ${url}`)}`)
  if (!pass) console.log(paint('31', `        Mong đợi ${want}${ok ? ', nhưng dữ liệu trả về không đúng' : ''}. Máy chủ báo: ${said}`))
  else if (said) console.log(paint('90', `        Máy chủ báo: ${said}`))
  return { ...r, pass }
}

function report() {
  const pass = rows.filter((r) => r.pass).length
  const cell = (s) => String(s).replace(/\|/g, '\\|')
  const lines = [
    '# Kết quả demo phần sinh viên', '',
    `Chạy lúc ${new Date().toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })} bằng \`scripts/demo-sinh-vien.cjs\`. Backend: \`${BASE}\`.`, '',
    `**${pass}/${rows.length} bước đạt.** Cột Thực tế ghi mã HTTP/mã nghiệp vụ và lời báo lỗi của máy chủ.`, '',
    ...[...new Set(rows.map((r) => r.title))].flatMap((t) => [`## ${t}`, '', '| Bước | Nội dung | API | Mong đợi | Thực tế | ms | Kết quả |', '|---|---|---|---|---|---|---|',
      ...rows.filter((r) => r.title === t).map((r) => `| ${r.no} | ${cell(r.name)} | \`${cell(r.req)}\` | ${r.want} | ${r.got}${r.said ? `: ${cell(r.said)}` : ''} | ${r.ms} | ${r.pass ? 'Đạt' : '**Hỏng**'} |`), '']),
  ]
  fs.writeFileSync(OUT, lines.join('\n'))
  return pass
}

// ---------- Nhập liệu ----------
function ask(prompt, hidden = false) {
  return new Promise((resolve) => {
    const { stdin, stdout } = process
    stdout.write(prompt)
    if (!stdin.isTTY) {
      stdout.write('\n')
      return resolve('')
    }
    let text = ''
    const finish = (value) => {
      stdin.off('data', onData)
      stdin.setRawMode(false)
      stdin.pause()
      stdout.write('\n')
      resolve(value)
    }
    const onData = (chunk) => {
      for (const c of chunk) {
        if (c === '\r' || c === '\n') return finish(text)
        if (c === '\u0003') {
          finish('')
          process.exit(130)
        }
        if (c === '\b' || c === '\u007f') {
          if (text) {
            text = text.slice(0, -1)
            stdout.write('\b \b')
          }
        } else if (c >= ' ') {
          text += c
          stdout.write(hidden ? '*' : c)
        }
      }
    }
    stdin.setEncoding('utf8')
    stdin.setRawMode(true)
    stdin.resume()
    stdin.on('data', onData)
  })
}

async function signIn(email) {
  for (let i = 0; i < 3; i++) {
    const password = process.env.SQB_STUDENT_PASSWORD || (await ask(`Mật khẩu của ${email}: `, true))
    if (!password) return 'Chưa nhập mật khẩu.'
    const r = await login(email, password)
    if (r.data?.access_token) {
      if (r.data.role !== 'STUDENT') return `Tài khoản này là ${r.data.role}, script chỉ dành cho sinh viên.`
      if (r.data.account_state && r.data.account_state !== 'ACTIVE') return 'Tài khoản chưa kích hoạt xong. Hãy đăng nhập trên web trước.'
      session = { token: r.data.access_token, email, password }
      return null
    }
    if (r.http === 0 || r.http >= 500) return `${r.message || 'Máy chủ đang lỗi'} (${r.http}).`
    console.log(paint('31', `Không đăng nhập được: ${r.message} (${r.http} / ${r.code})`))
    if (process.env.SQB_STUDENT_PASSWORD) break
  }
  return 'Sai email hoặc mật khẩu.'
}

async function main() {
  const args = process.argv.slice(2)
  const flag = (name) => args.includes(name)
  pauseBetween = flag('--tung-phan')
  const nick = args.find((a) => !a.startsWith('--')) || (await ask('Email hoặc nick sinh viên: '))
  if (!nick) throw new Error('Thiếu nick. Cách dùng: node scripts/demo-sinh-vien.cjs <nick>')
  const email = nick.includes('@') ? nick : `${nick}@sis.hust.edu.vn`

  const problem = await signIn(email)
  if (problem) throw new Error(problem)
  console.log(paint('1', '\nTEST SCRIPT PHẦN SINH VIÊN'))
  console.log(`Backend: ${BASE}`)

  await group('Đăng nhập')
  await step('Email không tồn tại', 'POST', '/auth/login', '400/9990', { as: 'anon', body: { email: 'khong-ton-tai@example.com', password: 'sai-mat-khau', device_id: 'demo-test-script', platform: 'WEB' } })
  await step('Bỏ trống email và mật khẩu', 'POST', '/auth/login', '400/1002', { as: 'anon', body: { email: '', password: '', device_id: 'demo-test-script', platform: 'WEB' } })
  await step('Chưa đăng nhập mà xem hồ sơ', 'GET', '/users/me', '401/9998', { as: 'anon' })
  await step('Token giả', 'GET', '/users/me', '401/9998', { as: 'bad' })
  await step('Đăng nhập đúng, đọc được hồ sơ', 'GET', '/users/me', 'ok', { check: (d) => d.role === 'STUDENT' && d.email.toLowerCase() === email.toLowerCase() })

  const rand = (min, max) => min + Math.floor(Math.random() * (max - min))
  await flow({
    keep: flag('--giu-phien'),
    classCode: args.find((a) => a.startsWith('--lop='))?.slice(6) || '171000',
    n: [rand(20, 990), rand(2, 60), rand(5, 900)],
  })

  await group('Đăng xuất')
  await step('Đăng xuất phiên của script', 'POST', '/auth/logout', 'ok')

  const pass = report()
  const times = rows.map((r) => r.ms).sort((a, b) => a - b)
  console.log(`\n${paint(pass === rows.length ? '32' : '31', `KẾT QUẢ: ${pass}/${rows.length} bước đạt`)}, mức giữa ${times[Math.floor(times.length / 2)]} ms mỗi lệnh.`)
  console.log(`Bảng chi tiết: ${path.relative(process.cwd(), OUT) || OUT}`)
  process.exitCode = pass === rows.length ? 0 : 1
}

main().catch((e) => {
  console.error(paint('31', e.message))
  process.exitCode = 1
})
