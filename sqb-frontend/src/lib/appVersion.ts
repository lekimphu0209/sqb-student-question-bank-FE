// Tên file JS và CSS chính có mã băm theo nội dung, nên đổi bản deploy là đổi tên.
// So cả CSS: có lần deploy chỉ sửa font/giao diện, file JS giữ nguyên tên.
function assetsOf(doc: Document): string | null {
  const urls = [...doc.querySelectorAll('script[type="module"][src], link[rel="stylesheet"][href]')]
    .map((el) => el.getAttribute('src') ?? el.getAttribute('href') ?? '')
    .filter((u) => u.startsWith('/assets/'))
  return urls.length ? urls.sort().join('|') : null
}

// Ghi lại ngay khi nạp app, trước khi các trang lazy chèn thêm CSS của chúng
export const RUNNING_VERSION = assetsOf(document)

// null khi không đọc được (mất mạng, máy chủ lỗi, trang lạ): không kết luận gì
export async function fetchLiveVersion(): Promise<string | null> {
  try {
    const res = await fetch('/', { cache: 'no-store' })
    if (!res.ok) return null
    return assetsOf(new DOMParser().parseFromString(await res.text(), 'text/html'))
  } catch {
    return null
  }
}

// Bấm sang trang chưa tải mà bản đang chạy đã bị thay: tệp cũ không còn, nạp lại một lần để lấy bản mới.
// Mất mạng cũng làm hỏng tệp, nên chỉ nạp lại khi chắc chắn máy chủ có bản khác.
export function reloadOnStaleChunk() {
  window.addEventListener('vite:preloadError', async () => {
    const KEY = 'sqb-stale-reload'
    try {
      if (Date.now() - Number(sessionStorage.getItem(KEY) ?? 0) < 60_000) return
      const live = await fetchLiveVersion()
      if (!RUNNING_VERSION || !live || live === RUNNING_VERSION) return
      sessionStorage.setItem(KEY, String(Date.now()))
      window.location.reload()
    } catch {
      // không ghi được sessionStorage: bỏ qua để tránh nạp lại vòng lặp
    }
  })
}
