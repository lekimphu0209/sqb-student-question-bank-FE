import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { deviceApi } from '@/api/endpoints'
import type { Device } from '@/api/types'
import { CardSkeleton, EmptyState, ErrorBox, Modal, timeAgo, PageHeader } from '@/components/ui'
import { toast } from '@/lib/toast'
import { Globe, Monitor, Smartphone, Trash2, type LucideIcon } from 'lucide-react'

const PLATFORMS: Record<string, [LucideIcon, string]> = {
  WEB: [Globe, 'Trình duyệt web'], DESKTOP: [Monitor, 'Máy tính'], ANDROID: [Smartphone, 'Android'], IOS: [Smartphone, 'iPhone/iPad'],
}
const platformOf = (p?: string | null): [LucideIcon, string] => PLATFORMS[p ?? ''] ?? [Globe, p || 'Không rõ']

// Tên thiết bị web là chuỗi user agent thô — rút gọn thành "Trình duyệt trên Windows"
function deviceLabel(name?: string | null): string {
  if (!name || !name.startsWith('Mozilla/')) return name ?? ''
  const os = /Android/.test(name) ? 'Android' : /iPhone|iPad/.test(name) ? 'iOS' : /Windows/.test(name) ? 'Windows' : /Mac OS/.test(name) ? 'macOS' : /Linux/.test(name) ? 'Linux' : ''
  return os ? `Trình duyệt trên ${os}` : 'Trình duyệt web'
}

export default function DevicesPage() {
  const qc = useQueryClient()
  const [confirmRemove, setConfirmRemove] = useState<Device | null>(null)
  const q = useQuery({ queryKey: ['devices'], queryFn: deviceApi.list })
  const logoutDevice = useMutation({
    mutationFn: (id: number) => deviceApi.logoutDevice(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['devices'] })
      toast('Đã đăng xuất thiết bị', 'success')
    },
    onError: (e: Error) => toast(e.message, 'error'),
  })
  const remove = useMutation({
    mutationFn: (id: number) => deviceApi.remove(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['devices'] })
      setConfirmRemove(null)
      toast('Đã xoá thiết bị', 'success')
    },
    onError: (e: Error) => toast(e.message, 'error'),
  })

  return (
    <>
      <PageHeader title="Thiết bị đã đăng nhập" desc="Nếu thấy thiết bị lạ, hãy đăng xuất thiết bị đó rồi đổi mật khẩu." />

      {q.isPending && <CardSkeleton />}
      {q.isError && <ErrorBox error={q.error} onRetry={() => q.refetch()} />}
      {q.isSuccess && q.data.devices.length === 0 && <EmptyState>Không có thiết bị nào.</EmptyState>}

      {q.data?.devices.map((d) => {
        const [Icon, platform] = platformOf(d.platform)
        return (
        <div key={d.user_device_id} className="card flex flex-wrap items-center gap-3">
          <span className="w-10 h-10 rounded-full bg-primary/10 text-primary flex items-center justify-center shrink-0"><Icon size={20} /></span>
          <div className="flex-1 min-w-[180px]">
            <div className="font-semibold text-sm">
              {deviceLabel(d.device_name) || platform}
              {d.is_current_device && <span className="ml-2 text-xs text-success">(Thiết bị này)</span>}
            </div>
            <div className="text-xs text-textMuted">
              {platform} · {d.app_version ? `v${d.app_version} · ` : ''}hoạt động {timeAgo(d.last_active_at).toLowerCase()}
            </div>
          </div>
          {!d.is_current_device && (
            <div className="flex gap-2">
              {d.is_active && (
                <button
                  className="btn-ghost text-danger text-sm"
                  disabled={logoutDevice.isPending}
                  onClick={() => logoutDevice.mutate(d.user_device_id)}
                >
                  Đăng xuất
                </button>
              )}
              <button className="btn-ghost text-danger text-sm" onClick={() => setConfirmRemove(d)}>
                <Trash2 size={14} className="inline mr-1 -mt-0.5" />
                Xoá
              </button>
            </div>
          )}
        </div>
        )
      })}

      <Modal open={confirmRemove !== null} onClose={() => setConfirmRemove(null)} title="Xoá thiết bị?">
        <p className="text-sm text-textMuted">
          Xoá "{deviceLabel(confirmRemove?.device_name) || platformOf(confirmRemove?.platform)[1]}" khỏi danh sách thiết bị đã đăng nhập.
        </p>
        <div className="mt-4 flex justify-end gap-2">
          <button className="btn-ghost" onClick={() => setConfirmRemove(null)}>
            Huỷ
          </button>
          <button
            className="btn-ghost text-danger"
            disabled={remove.isPending}
            onClick={() => confirmRemove && remove.mutate(confirmRemove.user_device_id)}
          >
            {remove.isPending ? 'Đang xoá...' : 'Xoá thiết bị'}
          </button>
        </div>
      </Modal>
    </>
  )
}
