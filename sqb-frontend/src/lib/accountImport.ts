import type { BulkUser } from '@/api/types'
import { EMAIL_REGEX } from './validation'

// Đọc danh sách tài khoản dán từ Excel (ngăn cách bằng tab) hoặc tệp CSV (dấu phẩy / chấm phẩy)

type Field = keyof Omit<BulkUser, 'timezone'>

// Thứ tự cột khi danh sách không có dòng tiêu đề
export const IMPORT_COLUMNS: { field: Field; label: string; names: string[] }[] = [
  { field: 'email', label: 'Email', names: ['email'] },
  { field: 'full_name', label: 'Họ tên', names: ['ho ten', 'ho va ten', 'full_name', 'full name'] },
  { field: 'student_lecturer_code', label: 'Mã số', names: ['ma so', 'mssv', 'msgv', 'ma sinh vien', 'student_lecturer_code'] },
  { field: 'role', label: 'Vai trò', names: ['vai tro', 'role'] },
  { field: 'school_faculty', label: 'Trường/Khoa', names: ['truong/khoa', 'khoa', 'truong', 'school_faculty'] },
  { field: 'major', label: 'Ngành', names: ['nganh', 'chuyen nganh', 'major'] },
  { field: 'class_name', label: 'Lớp', names: ['lop', 'ten lop', 'class_name'] },
  { field: 'gender', label: 'Giới tính', names: ['gioi tinh', 'gender'] },
  { field: 'date_of_birth', label: 'Ngày sinh', names: ['ngay sinh', 'date_of_birth'] },
]

export interface ParsedRow {
  line: number
  user: BulkUser
  error: string | null
}

const plain = (s: string) =>
  s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').trim().toLowerCase()

// Tách ô theo chuẩn CSV: ô trong ngoặc kép được chứa dấu ngăn cách, xuống dòng và "" (ngoặc kép thật)
function splitCells(text: string, sep: string): { line: number; cells: string[] }[] {
  const rows: { line: number; cells: string[] }[] = []
  let cells: string[] = []
  let cell = ''
  let quoted = false
  let line = 1
  let start = 1
  const endRow = () => {
    cells.push(cell)
    if (cells.some((c) => c.trim())) rows.push({ line: start, cells })
    cells = []
    cell = ''
  }
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (ch === '\n') line++
    if (quoted) {
      if (ch !== '"') cell += ch
      else if (text[i + 1] === '"') {
        cell += '"'
        i++
      } else quoted = false
    } else if (ch === '"' && !cell.trim()) {
      quoted = true
      cell = ''
    } else if (ch === sep) {
      cells.push(cell)
      cell = ''
    } else if (ch === '\n') {
      endRow()
      start = line
    } else cell += ch
  }
  endRow()
  return rows
}

function toIsoDate(raw: string): string | null {
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(raw)
  const vn = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(raw)
  if (!iso && !vn) return null
  const [y, m, d] = iso ? iso.slice(1) : vn!.slice(1).reverse()
  const s = `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`
  const date = new Date(`${s}T00:00:00Z`)
  // 31/02 bị Date đẩy sang tháng 3 nên phải so ngược lại
  return !isNaN(date.getTime()) && date.toISOString().startsWith(s) ? s : null
}

const ROLES: Record<string, BulkUser['role']> = {
  '': 'STUDENT', student: 'STUDENT', 'sinh vien': 'STUDENT', sv: 'STUDENT',
  lecturer: 'LECTURER', 'giang vien': 'LECTURER', gv: 'LECTURER',
}
const GENDERS: Record<string, BulkUser['gender']> = {
  '': undefined, male: 'MALE', nam: 'MALE', female: 'FEMALE', nu: 'FEMALE', other: 'OTHER', khac: 'OTHER',
}

export function parseAccounts(input: string): ParsedRow[] {
  const text = input.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').normalize('NFC')
  const first = text.split('\n').find((l) => l.trim()) ?? ''
  const sep = first.includes('\t') ? '\t' : first.split(';').length > first.split(',').length ? ';' : ','
  const rows = splitCells(text, sep)
  if (!rows.length) return []

  let order: (Field | undefined)[] = IMPORT_COLUMNS.map((c) => c.field)
  const head = rows[0].cells.map(plain)
  if (head.includes('email')) {
    order = head.map((h) => IMPORT_COLUMNS.find((c) => c.names.includes(h))?.field)
    rows.shift()
  }

  const seen = new Set<string>()
  return rows.map(({ line, cells }) => {
    const v: Partial<Record<Field, string>> = {}
    order.forEach((f, i) => {
      if (f) v[f] = (cells[i] ?? '').trim()
    })
    const role = ROLES[plain(v.role ?? '')]
    const genderKey = plain(v.gender ?? '')
    const dob = v.date_of_birth ? toIsoDate(v.date_of_birth) : undefined
    const email = v.email ?? ''
    let error: string | null = null
    if (!EMAIL_REGEX.test(email)) error = 'Email không đúng'
    else if (seen.has(email.toLowerCase())) error = 'Email bị trùng trong danh sách'
    else if (!v.full_name) error = 'Thiếu họ tên'
    else if (!role) error = `Vai trò "${v.role}" không hợp lệ`
    else if (!(genderKey in GENDERS)) error = `Giới tính "${v.gender}" không hợp lệ`
    else if (dob === null) error = `Ngày sinh "${v.date_of_birth}" không hợp lệ`
    seen.add(email.toLowerCase())
    return {
      line,
      error,
      user: {
        email,
        full_name: v.full_name ?? '',
        role: role ?? 'STUDENT',
        student_lecturer_code: v.student_lecturer_code || undefined,
        school_faculty: v.school_faculty || undefined,
        major: v.major || undefined,
        class_name: v.class_name || undefined,
        gender: GENDERS[genderKey],
        date_of_birth: dob ?? undefined,
        timezone: 'Asia/Ho_Chi_Minh',
      },
    }
  })
}

// Excel trên Windows có thể lưu UTF-16 hoặc bảng mã cũ; báo lỗi rõ thay vì nhập tên bị hỏng dấu
export async function readTextFile(file: File): Promise<string> {
  const buf = await file.arrayBuffer()
  const b = new Uint8Array(buf)
  if (b[0] === 0x50 && b[1] === 0x4b) throw new Error('Đây là tệp Excel. Hãy lưu thành "CSV UTF-8" hoặc chép các ô rồi dán vào khung.')
  if (b[0] === 0xff && b[1] === 0xfe) return new TextDecoder('utf-16le').decode(buf)
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(buf)
  } catch {
    throw new Error('Tệp không dùng bảng mã UTF-8 nên chữ có dấu sẽ hỏng. Hãy lưu lại bằng kiểu "CSV UTF-8".')
  }
}

// Ô bắt đầu bằng = + - @ bị Excel hiểu là công thức. Thêm dấu ' để chặn; mật khẩu tạm thì phải giữ nguyên
// từng ký tự nên bọc dạng ="..." cho Excel hiện đúng chuỗi.
function csvCell(v: string, exact = false): string {
  const risky = /^[=+\-@\t]/.test(v)
  const s = !risky ? v : exact ? `="${v.replace(/"/g, '""')}"` : `'${v}`
  return `"${s.replace(/"/g, '""')}"`
}

export function credentialsCsv(rows: { full_name: string | null; student_lecturer_code: string | null; email: string; temporary_password: string }[]) {
  const lines = rows.map((r) =>
    [csvCell(r.full_name ?? ''), csvCell(r.student_lecturer_code ?? ''), csvCell(r.email), csvCell(r.temporary_password, true)].join(','),
  )
  return '\uFEFF' + ['Họ tên,Mã số,Email,Mật khẩu tạm', ...lines].join('\r\n')
}
