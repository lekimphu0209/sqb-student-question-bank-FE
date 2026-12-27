// Tiếng Việt có 2 cách mã hoá: dựng sẵn (ế = 1 ký tự) và tổ hợp (e + ^ + ´). Dạng tổ hợp làm dấu bị lệch
// và tìm kiếm không khớp, nên đưa hết về dựng sẵn (NFC). Bỏ qua URL để không làm hỏng đường dẫn tệp.
export function nfc(s: string): string {
  return /^(https?:|data:|blob:)/i.test(s) ? s : s.normalize('NFC')
}

export function nfcDeep<T>(v: T): T {
  if (typeof v === 'string') return nfc(v) as T
  if (Array.isArray(v)) return v.map(nfcDeep) as T
  if (v && Object.getPrototypeOf(v) === Object.prototype) {
    const out: Record<string, unknown> = {}
    for (const [k, x] of Object.entries(v)) out[k] = nfcDeep(x)
    return out as T
  }
  return v // FormData, File, Date...
}
