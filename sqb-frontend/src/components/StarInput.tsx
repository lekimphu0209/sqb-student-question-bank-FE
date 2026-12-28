import { Star } from 'lucide-react'
import { GRADE_LABELS } from '@/lib/grades'

export default function StarInput({
  value, onChange, disabled, label,
}: {
  value: number
  onChange: (stars: number) => void
  disabled?: boolean
  label: string
}) {
  return (
    <div className="flex items-center gap-2">
      <div role="radiogroup" aria-label={label} className="flex">
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            role="radio"
            aria-checked={value === n}
            aria-label={`${n} sao, ${GRADE_LABELS[n]}`}
            title={GRADE_LABELS[n]}
            disabled={disabled}
            className="p-1.5 rounded hover:bg-hoverBg disabled:cursor-not-allowed"
            onClick={() => onChange(n)}
          >
            <Star size={20} className={n <= value ? 'fill-current text-warning' : 'text-textMuted'} />
          </button>
        ))}
      </div>
      <span className="text-xs text-textMuted">{value ? `${value}/5 · ${GRADE_LABELS[value]}` : 'Chưa chấm'}</span>
    </div>
  )
}
