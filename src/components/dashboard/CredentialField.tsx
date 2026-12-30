import { useState } from 'react'
import { Check, Copy, Eye, EyeOff } from 'lucide-react'
import NotSet from './NotSet'

/** `masked` = false para usuarios: se ven tal cual; solo las contraseñas van ocultas con el ojo. */
export default function CredentialField({ label, value, masked = true }: { label: string; value: string; masked?: boolean }) {
  const [show, setShow] = useState(false)
  const [copied, setCopied] = useState(false)

  const copyValue = async () => {
    if (!value) return
    try {
      await navigator.clipboard.writeText(value)
      setCopied(true)
    } catch {
      return
    }
    setTimeout(() => setCopied(false), 1500)
  }

  return (
    <div className="min-w-0">
      <p className="mb-1 text-xs text-muted">{label}</p>
      <div className="flex h-8 items-center justify-between gap-1 rounded-control border border-line bg-bg pl-2.5 pr-1">
        <span className="data truncate text-fg">
          {value ? (show || !masked ? value : '••••••••••') : <NotSet />}
        </span>
        <span className="flex flex-shrink-0 items-center">
          {masked && <button
            type="button"
            onClick={() => setShow(!show)}
            disabled={!value}
            className="btn-icon h-7 w-7"
            title={show ? `Hide ${label}` : `Show ${label}`}
            aria-label={show ? `Hide ${label}` : `Show ${label}`}
          >
            {show ? <EyeOff size={13} /> : <Eye size={13} />}
          </button>}
          <button
            type="button"
            onClick={copyValue}
            disabled={!value}
            className={`btn-icon h-7 w-7 ${copied ? 'text-ok' : ''}`}
            title={copied ? 'Copied' : `Copy ${label}`}
            aria-label={copied ? `${label} copied` : `Copy ${label}`}
          >
            {copied ? <Check size={13} /> : <Copy size={13} />}
          </button>
        </span>
      </div>
    </div>
  )
}
