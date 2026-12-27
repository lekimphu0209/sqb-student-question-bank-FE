// Vercel serverless proxy: /api/* (rewrite) -> backend.
// Backend chặn Origin/Referer lạ (403) — rewrite về origin backend, giống nginx.conf / vite.config.ts.
// Lưu ý: WebSocket (chat /api/v1/ws) KHÔNG đi qua function — FE connect thẳng qua VITE_WS_URL.
// vercel.json rewrite: /api/v1/:path* -> /api/proxy (path lấy lại từ req.url gốc / header x-vercel).

import { request as httpsRequest } from 'node:https'

// Kiểu tối thiểu cho Node req/res của Vercel (tránh phải thêm @types/node chỉ cho file này)
interface NodeRequest {
  url?: string
  method?: string
  headers: Record<string, string | string[] | undefined>
  query?: Record<string, string | string[] | undefined>
  // Vercel runtime parse sẵn body (JSON object / string / Buffer) và CONSUME stream —
  // stream req lúc này rỗng, forward stream sẽ gửi body trống (bug login 9990 production)
  body?: unknown
}
interface NodeResponse {
  statusCode: number
  setHeader(name: string, value: string | string[]): void
  end(body?: unknown): void
}

// Backend mới (2026-12): hieudv.id.vn — override bằng env BACKEND_URL trên Vercel nếu cần
const BACKEND = process.env.BACKEND_URL || 'https://hieudv.id.vn'
const BACKEND_HOST = new URL(BACKEND).host
const CHAT_RETRIES = 12

// Header hop-by-hop không forward qua proxy
const SKIP_REQ = new Set([
  'host', 'connection', 'content-length', 'transfer-encoding',
  'keep-alive', 'upgrade', 'expect',
])
// content-encoding: undici (node fetch) TỰ decompress gzip/br — body forward đi đã giải nén,
// nếu giữ header này client sẽ decompress lần nữa -> body rỗng/hỏng (bug login production:
// response lỗi nhỏ không bị gzip nên tưởng OK, response login thành công lớn bị gzip -> trắng)
const SKIP_RES = new Set(['connection', 'transfer-encoding', 'keep-alive', 'content-length', 'content-encoding'])

// Gửi trên một kết nối MỚI. fetch giữ kết nối cũ, mà cùng kết nối thì luôn về cùng một máy backend.
function postFresh(url: string, headers: Headers, body: string | Uint8Array | undefined): Promise<Response> {
  return new Promise((resolve, reject) => {
    const h: Record<string, string> = {}
    headers.forEach((v, k) => (h[k] = v))
    const data = typeof body === 'string' ? new TextEncoder().encode(body) : body
    h['content-length'] = String(data?.byteLength ?? 0)
    const req = httpsRequest(url, { method: 'POST', agent: false, headers: h }, (r) => {
      const chunks: Uint8Array[] = []
      r.on('data', (c: Uint8Array) => chunks.push(c))
      r.on('error', reject)
      r.on('end', () => {
        const status = r.statusCode ?? 502
        const out = new Headers()
        for (const [k, v] of Object.entries(r.headers)) if (v) out.set(k, String(v))
        resolve(new Response(status === 204 ? null : Buffer.concat(chunks), { status, headers: out }))
      })
    })
    req.on('error', reject)
    req.end(data)
  })
}

export default async function handler(req: NodeRequest, res: NodeResponse) {
  const raw = req.url || '/'

  const u = new URL(raw, 'http://x')

  // Path gốc: ưu tiên query param __t (do rewrite inject), fallback lấy từ req.url nếu nó giữ /api/v1/*
  let apiPath = '/api/v1'
  let qs = ''
  const injected = u.searchParams.get('__t')
  if (injected) {
    apiPath = injected.startsWith('/') ? injected : `/${injected}`
    // Bỏ tham số inject: __t (của mình), path (Vercel wildcard param), __debug
    u.searchParams.delete('__t')
    u.searchParams.delete('__debug')
    u.searchParams.delete('path')
    qs = u.search
  } else if (raw.startsWith('/api/')) {
    const i = raw.indexOf('?')
    apiPath = i >= 0 ? raw.slice(0, i) : raw
    qs = i >= 0 ? raw.slice(i) : ''
  }
  const target = `${BACKEND}${apiPath}${qs}`

  const headers = new Headers()
  for (const [k, v] of Object.entries(req.headers)) {
    if (!v || SKIP_REQ.has(k)) continue
    // Bỏ header do Vercel/proxy inject — backend WAF có thể check x-forwarded-host/forwarded
    if (k.startsWith('x-vercel') || k.startsWith('x-forwarded') || k === 'forwarded' || k.startsWith('cf-')) continue
    headers.set(k, Array.isArray(v) ? v.join(', ') : v)
  }
  headers.set('host', BACKEND_HOST)
  headers.set('origin', BACKEND)
  headers.set('referer', `${BACKEND}/`)

  try {
    const hasBody = req.method !== 'GET' && req.method !== 'HEAD'
    // Ưu tiên body đã parse; fallback stream cho trường hợp runtime không parse (multipart...)
    let payload: BodyInit | undefined
    if (hasBody) {
      const b = req.body
      const declared = Number(req.headers['content-length'] ?? 0) > 0 || !!req.headers['transfer-encoding']
      if (b === '' || (b == null && !declared)) {
        // POST không body (VD /auth/refresh đọc cookie): giữ nguyên là không body
        payload = undefined
      } else if (b === undefined || b === null) {
        payload = req as unknown as BodyInit
      } else if (b instanceof Uint8Array || typeof b === 'string') {
        payload = b as BodyInit
      } else {
        payload = JSON.stringify(b)
      }
    }
    const init = {
      method: req.method || 'GET',
      headers,
      ...(payload !== undefined ? { body: payload, duplex: 'half' } : {}),
    } as RequestInit

    let upstream = await fetch(target, init)
    // Backend chia gói lần lượt cho nhiều máy mà không giữ phiên SockJS ở một máy: rơi nhầm máy bị 404 và chat rớt.
    // 404 nghĩa là máy đó không biết phiên này nên chưa xử lý gì, gửi lại không bị trùng tin.
    const isChat = /^\/api\/v1\/ws\/[^/]+\/[^/]+\/xhr(_send)?$/.test(apiPath)
    const replayable = payload === undefined || typeof payload === 'string' || payload instanceof Uint8Array
    if (isChat) headers.set('accept-encoding', 'identity') // node:https không tự giải nén
    for (let i = 0; isChat && replayable && upstream.status === 404 && i < CHAT_RETRIES; i++) {
      await upstream.arrayBuffer() // đọc hết để trả kết nối về pool
      // Nghỉ ngẫu nhiên: gửi lại đều nhịp với người khác thì lượt nào cũng rơi đúng vào máy sai
      if (i > 0) await new Promise((r) => setTimeout(r, Math.random() * 60))
      upstream = await postFresh(target, headers, payload as string | Uint8Array | undefined)
    }

    res.statusCode = upstream.status
    upstream.headers.forEach((v, k) => {
      if (!SKIP_RES.has(k) && k !== 'set-cookie') res.setHeader(k, v)
    })
    // Nhiều Set-Cookie phải gửi thành nhiều header, setHeader từng cái sẽ đè mất cookie trước
    const cookies = upstream.headers.getSetCookie()
    if (cookies.length) res.setHeader('set-cookie', cookies)
    res.end(new Uint8Array(await upstream.arrayBuffer()))
  } catch (e) {
    res.statusCode = 502
    res.setHeader('content-type', 'application/json')
    res.end(JSON.stringify({ code: '0502', message: `Proxy error: ${(e as Error).message}` }))
  }
}
