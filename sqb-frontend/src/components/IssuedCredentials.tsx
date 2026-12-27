import { useCallback, useEffect } from 'react'
import { useBeforeUnload, useBlocker } from 'react-router-dom'
import { Copy, Download } from 'lucide-react'
import type { IssuedCredential } from '@/api/types'
import { credentialsCsv } from '@/lib/accountImport'
import { toast } from '@/lib/toast'
import { ConfirmModal } from './ui'

// Mật khẩu tạm backend chỉ trả một lần: chỉ giữ trong bộ nhớ trang, không ghi vào localStorage hay cache
export default function IssuedCredentials({ items, onSaved }: { items: IssuedCredential[]; onSaved: () => void }) {
  async function copy() {
    const text = items.map((c) => [c.full_name ?? '', c.student_lecturer_code ?? '', c.email, c.temporary_password].join('\t')).join('\n')
    try {
      await navigator.clipboard.writeText(text)
      toast('Đã chép danh sách mật khẩu tạm', 'success')
      onSaved()
    } catch {
      toast('Trình duyệt không cho chép. Hãy tải tệp CSV.', 'error')
    }
  }
  function download() {
    const url = URL.createObjectURL(new Blob([credentialsCsv(items)], { type: 'text/csv;charset=utf-8' }))
    const a = document.createElement('a')
    a.href = url
    a.download = 'mat-khau-tam.csv'
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 10_000)
    onSaved()
  }
  return (
    <div className="space-y-2">
      <p className="text-sm">
        <b>{items.length} mật khẩu tạm.</b> Danh sách này chỉ hiện một lần, hãy chép hoặc tải về trước khi rời trang.
      </p>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn-ghost" onClick={copy}><Copy size={16} /> Chép</button>
        <button type="button" className="btn-ghost" onClick={download}><Download size={16} /> Tải CSV</button>
      </div>
      <ul className="rounded-lg border border-border divide-y divide-border max-h-80 overflow-y-auto fb-scroll">
        {items.map((c) => (
          <li key={c.user_id} className="px-3 py-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
            <span className="min-w-0">
              <span className="block text-sm font-semibold break-words">{c.full_name || c.email}</span>
              <span className="block text-xs text-textMuted break-all">{[c.student_lecturer_code, c.email].filter(Boolean).join(' · ')}</span>
            </span>
            <code className="text-sm break-all select-all">{c.temporary_password}</code>
          </li>
        ))}
      </ul>
    </div>
  )
}

// Chặn rời trang khi mật khẩu tạm chưa được lưu. Mỗi trang chỉ gọi một lần (router chỉ hỗ trợ một blocker).
export function LeaveGuard({ active }: { active: boolean }) {
  const blocker = useBlocker(active)
  useBeforeUnload(useCallback((e: BeforeUnloadEvent) => { if (active) e.preventDefault() }, [active]))
  useEffect(() => {
    if (!active && blocker.state === 'blocked') blocker.reset()
  }, [active, blocker])
  if (blocker.state !== 'blocked') return null
  return (
    <ConfirmModal title="Chưa lưu mật khẩu tạm" confirmLabel="Vẫn rời trang" onConfirm={() => blocker.proceed()} onClose={() => blocker.reset()}>
      <p>Mật khẩu tạm sẽ mất khi bạn rời trang và không xem lại được. Bạn sẽ phải đặt lại mật khẩu cho từng tài khoản.</p>
    </ConfirmModal>
  )
}
