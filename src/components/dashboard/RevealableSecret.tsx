import { useEffect, useState } from 'react'
import { Check, Copy, Eye, EyeOff } from 'lucide-react'
import NotSet from './NotSet'

/**
 * A stored secret that is fetched only when revealed or copied (each fetch is
 * audited server-side). Forgets the value when `resetKey` changes.
 */
export default function RevealableSecret({ label, hasValue, reveal, resetKey }: {
  label: string
  hasValue: boolean
  reveal: () => Promise<string>
  resetKey: string
}) {
  const [value, setValue] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [copied, setCopied] = useState(false)
  const [error, setError] = useState('')

  // Never keep a revealed secret around after switching to another record.
  useEffect(() => {
    setValue(null)
    setError('')
  }, [resetKey])

  if (!hasValue) return <NotSet />

  const fetchValue = async () => {
    setBusy(true)
    setError('')
    try {
      return await reveal()
    } catch (revealError) {
      setError(revealError instanceof Error ? revealError.message : `Could not reveal the ${label}`)
      return null
    } finally {
      setBusy(false)
    }
  }

  const toggle = async () => {
    if (value !== null) {
      setValue(null)
      return
    }
    const fetched = await fetchValue()
    if (fetched !== null) setValue(fetched)
  }

  const copy = async () => {
    const current = value ?? await fetchValue()
    if (!current) return
    try {
      await navigator.clipboard.writeText(current)
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    } catch {
      setError(`Copy failed. Reveal the ${label} and copy it by hand.`)
    }
  }

  return (
    <span className="inline-flex items-center gap-0.5">
      <span className={`data text-fg ${value !== null ? '' : 'tracking-wider text-muted'}`}>
        {value !== null ? value || <NotSet /> : '••••••••'}
      </span>
      <button
        type="button"
        onClick={() => void toggle()}
        disabled={busy}
        className="rounded-control p-1.5 text-muted/70 transition-colors hover:bg-raised hover:text-fg disabled:opacity-40"
        title={value !== null ? `Hide ${label}` : `Reveal ${label}`}
        aria-label={value !== null ? `Hide ${label}` : `Reveal ${label}`}
      >
        {value !== null ? <EyeOff size={12} /> : <Eye size={12} />}
      </button>
      <button
        type="button"
        onClick={() => void copy()}
        disabled={busy}
        className={`rounded-control p-1.5 transition-colors disabled:opacity-40 ${copied ? 'text-ok' : 'text-muted/70 hover:bg-raised hover:text-fg'}`}
        title={copied ? 'Copied' : `Copy ${label}`}
        aria-label={copied ? `${label} copied` : `Copy ${label}`}
      >
        {copied ? <Check size={12} /> : <Copy size={12} />}
      </button>
      {error && <span className="ml-1 text-xs text-danger">{error}</span>}
    </span>
  )
}
