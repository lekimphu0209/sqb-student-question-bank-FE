import { forwardRef, type ChangeEvent } from 'react'
import { Upload } from 'lucide-react'

// Ô chọn tệp có nhãn tiếng Việt; ô gốc của trình duyệt hiện chữ theo ngôn ngữ máy. Đặt bên trong thẻ <label>.
const FilePicker = forwardRef<HTMLInputElement, { accept: string; fileName?: string | null; onChange: (e: ChangeEvent<HTMLInputElement>) => void }>(
  ({ accept, fileName, onChange }, ref) => (
    <span className="relative flex items-center gap-3 min-w-0">
      <input ref={ref} type="file" accept={accept} className="peer sr-only" onChange={onChange} />
      <span className="btn-ghost shrink-0 inline-flex items-center gap-1.5 text-sm cursor-pointer peer-focus-visible:ring-2 peer-focus-visible:ring-primary">
        <Upload size={15} /> Chọn tệp
      </span>
      {fileName !== null && <span className="text-sm text-textMuted truncate">{fileName || 'Chưa chọn tệp nào'}</span>}
    </span>
  ),
)
FilePicker.displayName = 'FilePicker'
export default FilePicker
