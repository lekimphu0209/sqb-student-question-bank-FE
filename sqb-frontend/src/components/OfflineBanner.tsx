import { useEffect, useState } from 'react'
import { WifiOff } from 'lucide-react'

// Banner cảnh báo toàn cục khi backend/mạng không ổn định.
// Hiện khi api client phát hiện >=3 lỗi mạng liên tiếp (event 'sqb:netdown'),
// tự ẩn khi có request thành công trở lại ('sqb:netup').
// Khác navigator.onLine: phát hiện được cả case máy vẫn online nhưng backend chết.
export default function OfflineBanner() {
  const [down, setDown] = useState(false)
  const [online, setOnline] = useState(() => navigator.onLine)

  useEffect(() => {
    const onDown = () => setDown(true)
    const onUp = () => setDown(false)
    const onOffline = () => setOnline(false)
    const onOnline = () => setOnline(true)
    window.addEventListener('sqb:netdown', onDown)
    window.addEventListener('sqb:netup', onUp)
    window.addEventListener('offline', onOffline)
    window.addEventListener('online', onOnline)
    return () => {
      window.removeEventListener('sqb:netdown', onDown)
      window.removeEventListener('sqb:netup', onUp)
      window.removeEventListener('offline', onOffline)
      window.removeEventListener('online', onOnline)
    }
  }, [])

  if (!online) {
    return (
      <div role="alert" className="sticky top-14 z-30 bg-dangerSolid text-white text-sm font-medium text-center py-2 px-4 flex items-center justify-center gap-2 animate-fade-in">
        <WifiOff size={16} /> Mất kết nối mạng — kiểm tra Wi-Fi/3G của bạn
      </div>
    )
  }
  if (down) {
    return (
      <div role="alert" className="sticky top-14 z-30 bg-warning text-white text-sm font-medium text-center py-2 px-4 flex items-center justify-center gap-2 animate-fade-in">
        <WifiOff size={16} /> Máy chủ đang phản hồi chậm hoặc gián đoạn — một số tính năng có thể tạm không tải được
      </div>
    )
  }
  return null
}
