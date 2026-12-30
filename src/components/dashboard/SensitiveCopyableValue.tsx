import { useState } from 'react'
import { Eye, EyeOff } from 'lucide-react'
import CopyableValue from './CopyableValue'
import NotSet from './NotSet'

export default function SensitiveCopyableValue({ value, label }: { value: string; label: string }) {
  const [revealed, setRevealed] = useState(false)

  if (!value) return <NotSet />

  return (
    <span className="inline-flex min-w-0 items-center gap-1">
      {revealed ? (
        <CopyableValue value={value} label={label} />
      ) : (
        <span className="data tracking-wider text-muted">••••••••</span>
      )}
      <button
        type="button"
        onClick={event => {
          event.stopPropagation()
          setRevealed(current => !current)
        }}
        className="flex-shrink-0 rounded-control p-1.5 text-muted/70 transition-colors hover:bg-raised hover:text-fg"
        title={revealed ? `Hide ${label}` : `Reveal ${label}`}
        aria-label={revealed ? `Hide ${label}` : `Reveal ${label}`}
      >
        {revealed ? <EyeOff size={12} /> : <Eye size={12} />}
      </button>
    </span>
  )
}
