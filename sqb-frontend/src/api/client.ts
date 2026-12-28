import { nfcDeep } from '@/lib/text'
import axios, { AxiosError, type AxiosRequestConfig, type InternalAxiosRequestConfig } from 'axios'
import { useAuthStore } from '@/store/auth'
import { MESSAGES } from '@/i18n/messages'

// Backend thực tế: snake_case, envelope { code, message, data }, success code = "1000"
export interface Envelope<T> {
  code: string
  message: string
  data: T
}

// Backend đôi khi trả thẳng mã lỗi (VD SESSION_NOT_FOUND) thay cho câu thông báo
const RAW_MESSAGES: Record<string, string> = {
  POST_NOT_FOUND: 'Không tìm thấy bài viết. Bài có thể đã bị xoá.',
  USER_NOT_FOUND: 'Không tìm thấy người dùng.',
  QUESTION_NOT_FOUND: 'Không tìm thấy câu hỏi.',
  SESSION_NOT_FOUND: 'Không tìm thấy phiên câu hỏi.',
  CONVERSATION_NOT_FOUND: 'Không tìm thấy cuộc trò chuyện.',
  COURSE_CLASS_NOT_FOUND: 'Không tìm thấy lớp học phần.',
  SESSION_REVIEW_FINALIZED: 'Phiên đã chốt, không thể thay đổi.',
  USER_IS_BLOCKED: 'Không thể thực hiện vì một trong hai người đã chặn người kia.',
  NO_ACTIVE_SEMESTER: 'Hiện không có học kỳ nào đang mở.',
  ACTIVE_SEMESTER_CONFLICT: 'Đang có học kỳ khác mở. Hãy chốt và đóng học kỳ đó trước.',
  SUBJECT_ALREADY_EXISTS: 'Mã môn học đã tồn tại.',
  USER_ALREADY_EXISTS: 'Email này đã có tài khoản.',
  BADGE_NAME_ALREADY_EXISTS: 'Tên huy hiệu đã tồn tại.',
  VERIFICATION_CODE_INVALID: 'Mã OTP không đúng hoặc đã hết hạn.',
  REPORT_CONFLICT: 'Báo cáo đã được người khác thay đổi.',
  ACTION_ALREADY_PERFORMED: 'Thao tác này vừa được thực hiện. Vui lòng chờ rồi thử lại.',
  ACTION_NOT_ALLOWED: 'Hệ thống không cho phép thao tác này ở trạng thái hiện tại.',
}

function readable(message: string): string {
  const m = message ?? ''
  if (!/^[A-Z][A-Z0-9]*(_[A-Z0-9]+)+$/.test(m)) return m
  return RAW_MESSAGES[m] ?? (m.endsWith('_NOT_FOUND') ? MESSAGES.notFound : m === 'ACCESS_DENIED' ? MESSAGES.accessDenied : m)
}

export class ApiError extends Error {
  code: string
  status?: number
  data?: unknown
  constructor(code: string, message: string, status?: number, data?: unknown) {
    super(readable(message))
    this.code = code
    this.status = status
    this.data = data
  }
}

// Cổng của backend chặn /admin/* và /auth/admin/* ngoài tên miền quản trị (sau Cloudflare Access): trả 403 dạng
// chữ thuần, không có phong bì. Nêu đúng nguyên nhân thay vì "Lỗi kết nối".
function badFormat(status: number | undefined, url = ''): ApiError {
  return status === 403 && /^\/(auth\/)?admin\//.test(url)
    ? new ApiError('ADMIN_HOST_ONLY', MESSAGES.adminHostOnly, status)
    : new ApiError('CLIENT_BAD_FORMAT', MESSAGES.connectionError, status)
}

export const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE || '/api/v1',
  timeout: 30000,
  headers: { 'Content-Type': 'application/json' },
})

api.interceptors.request.use((config) => {
  const token = useAuthStore.getState().accessToken
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

// ---- Auto refresh token (single-flight) ----
// Rule: 401 / code 9998 (TOKEN_INVALID_OR_EXPIRED) -> gọi /auth/refresh 1 lần -> retry request.
// Refresh thất bại -> logout, điều hướng về /login.
let refreshing: Promise<string> | null = null

export function doRefresh(): Promise<string> {
  if (!refreshing) {
    refreshing = (async () => {
      const { refreshToken } = useAuthStore.getState()
      try {
        const res = await axios.post<Envelope<{ access_token: string; refresh_token: string }>>(
          `${api.defaults.baseURL}/auth/refresh`,
          // Bản web: refresh token nằm trong cookie httpOnly, login trả refresh_token = null. Phải gọi KHÔNG kèm
          // body thì backend mới đọc cookie; gửi {} hoặc null sẽ bị 400/1002 (verified live 2026-12-28).
          refreshToken ? { refresh_token: refreshToken } : undefined,
          { timeout: 15000 },
        )
        const d = res.data
        if (!d || d.code !== '1000' || !d.data?.access_token) {
          throw new ApiError(d?.code ?? 'CLIENT_BAD_FORMAT', d?.message ?? MESSAGES.sessionExpired, res.status)
        }
        useAuthStore.getState().setTokens(d.data.access_token, d.data.refresh_token ?? refreshToken)
        return d.data.access_token
      } catch (e) {
        // Mất mạng / backend lỗi 5xx không có nghĩa là phiên hết hạn — giữ đăng nhập để thử lại sau
        if (e instanceof AxiosError && (!e.response || e.response.status >= 500)) {
          throw new ApiError('CLIENT_NETWORK', MESSAGES.connectionError, e.response?.status)
        }
        useAuthStore.getState().logout()
        if (e instanceof ApiError) throw e
        throw new ApiError('9998', MESSAGES.sessionExpired)
      }
    })().finally(() => {
      refreshing = null
    })
  }
  return refreshing
}

// ---- Backend/mạng down detection: đếm lỗi mạng liên tiếp, bắn event cho OfflineBanner ----
// navigator.onLine không đủ: backend chết nhưng máy vẫn online (case thực tế 2026-12).
// >=3 lỗi mạng liên tiếp (sau cả retry) => coi như backend/mạng không ổn định.
let netFailCount = 0
function reportNetFail() {
  netFailCount++
  if (netFailCount >= 3) window.dispatchEvent(new CustomEvent('sqb:netdown'))
}
function reportNetOk() {
  if (netFailCount >= 3) window.dispatchEvent(new CustomEvent('sqb:netup'))
  netFailCount = 0
}

type RetriedConfig = InternalAxiosRequestConfig & { _retried?: boolean }

// Thao tác ghi chạy lâu và không được lặp (chốt học kỳ, nhập hàng loạt): chờ tới 3 phút, KHÔNG tự gửi lại khi
// mất phản hồi — gửi lại có thể chạy hai lần và làm mất mật khẩu tạm chỉ trả về một lần.
export async function postOnce<T>(url: string, body?: unknown, config?: AxiosRequestConfig): Promise<T> {
  try {
    const cfg = { timeout: 180_000, ...config, _netRetried: true } as AxiosRequestConfig
    const res = await api.post<Envelope<T>>(url, body, cfg)
    return res.data.data
  } catch (e) {
    // 5xx không kèm phong bì của backend là lỗi từ proxy ở giữa: không biết backend đã chạy xong hay chưa
    const noAnswer = e instanceof ApiError && (e.code === 'CLIENT_NETWORK' || e.status === 502 || e.status === 504 || (e.code === 'CLIENT_BAD_FORMAT' && (e.status ?? 0) >= 500))
    if (noAnswer) {
      throw new ApiError(e.code, MESSAGES.outcomeUnknown, e.status)
    }
    throw e
  }
}

// Gọi API trả về phiên đăng nhập của NGƯỜI KHÁC (xác thực OTP hộ): bỏ qua cookie, nếu không cookie refresh
// của tài khoản mới sẽ đè lên phiên của quản trị viên đang dùng.
export async function postWithoutCookies<T>(url: string, body: unknown): Promise<T> {
  const send = async () => {
    let res: Response
    try {
      res = await fetch(`${api.defaults.baseURL}${url}`, {
        method: 'POST',
        credentials: 'omit',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${useAuthStore.getState().accessToken}` },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(30_000),
      })
    } catch {
      throw new ApiError('CLIENT_NETWORK', MESSAGES.connectionError)
    }
    const env = (await res.json().catch(() => null)) as Envelope<T> | null
    return { status: res.status, env }
  }
  let r = await send()
  if (r.status === 401 || r.env?.code === '9998') {
    await doRefresh()
    r = await send()
  }
  if (typeof r.env?.code !== 'string') throw badFormat(r.status, url)
  if (r.env.code !== '1000') throw new ApiError(r.env.code, r.env.message, r.status, r.env.data)
  return r.env.data
}

// Chuẩn hoá chữ tiếng Việt ở cả hai chiều
api.interceptors.request.use((cfg) => {
  // Mật khẩu phải giữ đúng từng ký tự người dùng gõ
  if (!cfg.url?.includes('/auth/')) cfg.data = nfcDeep(cfg.data)
  return cfg
})

api.interceptors.response.use(
  (res) => {
    reportNetOk()
    res.data = nfcDeep(res.data)
    const body = res.data as Envelope<unknown> | undefined
    if (!body || typeof body.code !== 'string') {
      throw new ApiError('CLIENT_BAD_FORMAT', MESSAGES.connectionError, res.status)
    }
    // 200 nhưng token hết hạn -> refresh + retry 1 lần
    if (body.code === '9998' && res.config && !(res.config as RetriedConfig)._retried) {
      const cfg = res.config as RetriedConfig
      cfg._retried = true
      return doRefresh().then((token) => {
        cfg.headers.Authorization = `Bearer ${token}`
        return api.request(cfg)
      })
    }
    if (body.code === '9998') useAuthStore.getState().logout()
    if (body.code !== '1000') {
      throw new ApiError(body.code, body.message, res.status, body.data)
    }
    return res
  },
  async (err: AxiosError<Envelope<unknown>>) => {
    const cfgNet = err.config as (InternalAxiosRequestConfig & { _netRetried?: boolean }) | undefined
    // Không có response (timeout/ECONNREFUSED/cold start): thử lại đúng 1 lần sau 1.5s, chỉ với yêu cầu gửi lại
    // không gây tác dụng phụ. Yêu cầu ghi có thể đã chạy xong ở máy chủ, tự gửi lại sẽ tạo hai bài, hai phiên...
    const safeToRepeat = cfgNet?.method === 'get' || cfgNet?.url === '/auth/login'
    if (!err.response && cfgNet && safeToRepeat && !cfgNet._netRetried) {
      cfgNet._netRetried = true
      await new Promise((r) => setTimeout(r, 1500))
      return api.request(cfgNet)
    }
    if (!err.response) {
      reportNetFail()
      const maybeDone = !safeToRepeat && navigator.onLine
      throw new ApiError('CLIENT_NETWORK', maybeDone ? MESSAGES.outcomeUnknown : MESSAGES.connectionError)
    }
    const body = err.response.data
    const cfg = err.config as RetriedConfig | undefined
    const tokenExpired = body?.code === '9998' || err.response.status === 401
    // Không retry chính request refresh/login
    const isAuthCall = !!cfg?.url?.includes('/auth/') && !cfg.url.includes('/auth/admin/')
    if (tokenExpired && cfg && !cfg._retried && !isAuthCall) {
      cfg._retried = true
      const token = await doRefresh()
      cfg.headers.Authorization = `Bearer ${token}`
      return api.request(cfg)
    }
    if (tokenExpired && !isAuthCall) useAuthStore.getState().logout()
    if (body && typeof body.code === 'string') {
      throw new ApiError(body.code, body.message, err.response.status, body.data)
    }
    throw badFormat(err.response.status, cfg?.url)
  },
)

export async function get<T>(url: string, params?: Record<string, unknown>): Promise<T> {
  const res = await api.get<Envelope<T>>(url, { params })
  return res.data.data
}
// Hai yêu cầu POST giống hệt nhau khi yêu cầu đầu chưa xong là do bấm đúp: dùng chung một kết quả.
// Trừ /react vì đó là nút bật/tắt, lần hai có nghĩa là gỡ.
const inFlight = new Map<string, Promise<unknown>>()
export async function post<T>(url: string, body?: unknown): Promise<T> {
  const send = async () => (await api.post<Envelope<T>>(url, body)).data.data
  if (url === '/react') return send()
  const key = `${url} ${JSON.stringify(body) ?? ''}`
  const running = inFlight.get(key) as Promise<T> | undefined
  if (running) return running
  const p = send().finally(() => inFlight.delete(key))
  inFlight.set(key, p)
  return p
}
export async function put<T>(url: string, body?: unknown): Promise<T> {
  const res = await api.put<Envelope<T>>(url, body)
  return res.data.data
}
export async function patch<T>(url: string, body?: unknown): Promise<T> {
  const res = await api.patch<Envelope<T>>(url, body)
  return res.data.data
}
export async function del<T>(url: string, body?: unknown): Promise<T> {
  const res = await api.delete<Envelope<T>>(url, { data: body })
  return res.data.data
}
