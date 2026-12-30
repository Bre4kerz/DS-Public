import { useState } from 'react'
import NotSet from './NotSet'
import { Check, Copy, X } from 'lucide-react'

export default function CopyableValue({ value, label = 'IP' }: { value: string; label?: string }) {
  const [copied, setCopied] = useState<boolean | 'failed'>(false)

  const copyValue = async (event: React.MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation()
    if (!value) return
    try {
      await navigator.clipboard.writeText(value)
      setCopied(true)
    } catch {
      setCopied('failed')
    }
    setTimeout(() => setCopied(false), 1500)
  }

  if (!value) return <NotSet />

  return (
    <span className="group/copy inline-flex min-w-0 items-center gap-1">
      <span className="data truncate text-fg">{value}</span>
      <button
        type="button"
        onClick={copyValue}
        className={`flex-shrink-0 rounded-control p-1.5 transition-colors ${
          copied === true ? 'text-ok' : copied === 'failed' ? 'text-danger' : 'text-muted/70 hover:bg-raised hover:text-fg'
        }`}
        title={copied === true ? 'Copied' : copied === 'failed' ? 'Copy failed' : `Copy ${label}`}
        aria-label={copied === true ? `${label} copied` : copied === 'failed' ? 'Copy failed' : `Copy ${label} ${value}`}
      >
        {copied === true ? <Check size={12} /> : copied === 'failed' ? <X size={12} /> : <Copy size={12} />}
      </button>
    </span>
  )
}
