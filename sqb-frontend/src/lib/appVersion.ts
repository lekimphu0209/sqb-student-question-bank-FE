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
