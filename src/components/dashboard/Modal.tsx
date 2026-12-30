import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'

const SIZES = {
  sm: 'max-w-sm',
  md: 'max-w-lg',
  lg: 'max-w-2xl',
  xl: 'max-w-4xl',
  '2xl': 'max-w-5xl',
} as const

type ModalProps = {
  title: ReactNode
  subtitle?: ReactNode
  icon?: ReactNode
  size?: keyof typeof SIZES
  onClose: () => void
  children: ReactNode
  footer?: ReactNode
  /** Content between the header and the scrolling body, such as filters. */
  toolbar?: ReactNode
  /** Stacked dialogs (a confirmation over another modal) sit one layer higher. */
  layer?: 'base' | 'top'
  /** Forms pass false so a stray click outside can't discard what was typed. */
  closeOnBackdrop?: boolean
  bodyClassName?: string
}

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

// While any dialog is open the app behind it is inert and does not scroll.
let openDialogs = 0
function lockApp() {
  openDialogs += 1
  if (openDialogs === 1) {
    document.getElementById('root')?.setAttribute('inert', '')
    document.body.style.overflow = 'hidden'
  }
}
function unlockApp() {
  openDialogs = Math.max(0, openDialogs - 1)
  if (openDialogs === 0) {
    document.getElementById('root')?.removeAttribute('inert')
    document.body.style.overflow = ''
  }
}

export default function Modal({
  title,
  subtitle,
  icon,
  size = 'md',
  onClose,
  children,
  footer,
  toolbar,
  layer = 'base',
  closeOnBackdrop = true,
  bodyClassName = 'p-5',
}: ModalProps) {
  const titleId = useId()
  const subtitleId = useId()
  const surfaceRef = useRef<HTMLDivElement>(null)
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose
  // Captured during the first render, before any autoFocus inside the dialog moves focus.
  const [returnFocusTo] = useState(() => document.activeElement as HTMLElement | null)

  useEffect(() => {
    const surface = surfaceRef.current
    lockApp()
    if (surface && !surface.contains(document.activeElement)) surface.focus()

    const onKeyDown = (event: KeyboardEvent) => {
      if (!surface) return
      // Only the top-most dialog reacts when dialogs are stacked.
      const dialogs = document.querySelectorAll('[data-modal-surface]')
      if (dialogs[dialogs.length - 1] !== surface) return
      if (event.key === 'Escape') {
        event.stopPropagation()
        onCloseRef.current()
        return
      }
      if (event.key !== 'Tab') return
      const focusable = Array.from(surface.querySelectorAll<HTMLElement>(FOCUSABLE))
      if (focusable.length === 0) {
        event.preventDefault()
        return
      }
      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      const active = document.activeElement
      const outside = !surface.contains(active) || active === surface
      if (event.shiftKey && (outside || active === first)) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && (outside || active === last)) {
        event.preventDefault()
        first.focus()
      }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      unlockApp()
      const target = returnFocusTo?.isConnected ? returnFocusTo : document.getElementById('main')
      target?.focus?.()
    }
  }, [returnFocusTo])

  return createPortal(
    <div
      className={`modal-backdrop fixed inset-0 flex items-center justify-center bg-scrim p-4 ${layer === 'top' ? 'z-[60]' : 'z-50'}`}
      onMouseDown={event => { if (closeOnBackdrop && event.target === event.currentTarget) onClose() }}
    >
      <div
        ref={surfaceRef}
        data-modal-surface
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={subtitle ? subtitleId : undefined}
        tabIndex={-1}
        className={`modal-surface flex max-h-[88dvh] w-full ${SIZES[size]} flex-col glass-strong rounded-panel text-fg outline-none`}
      >
        <header className="flex flex-shrink-0 items-start justify-between gap-4 border-b border-line px-5 py-4">
          <div className="flex min-w-0 items-start gap-3">
            {icon && <span className="mt-0.5 flex-shrink-0 text-muted">{icon}</span>}
            <div className="min-w-0">
              <h2 id={titleId} className="text-base font-semibold leading-snug text-fg">{title}</h2>
              {subtitle && <p id={subtitleId} className="mt-0.5 text-xs text-muted">{subtitle}</p>}
            </div>
          </div>
          <button type="button" onClick={onClose} className="btn-icon -mr-2 -mt-1" aria-label="Close">
            <X size={16} />
          </button>
        </header>
        {toolbar && <div className="flex-shrink-0 border-b border-line px-5 py-3">{toolbar}</div>}
        <div className={`min-h-0 flex-1 overflow-y-auto ${bodyClassName}`}>{children}</div>
        {footer && (
          <footer className="flex flex-shrink-0 flex-wrap items-center justify-end gap-2 border-t border-line px-5 py-3">
            {footer}
          </footer>
        )}
      </div>
    </div>,
    document.body,
  )
}

/** Inline status message used inside forms and dialogs. */
export function Notice({ tone, children }: { tone: 'ok' | 'danger' | 'warn' | 'info'; children: ReactNode }) {
  const styles = {
    ok: 'border-ok/40 bg-ok/10 text-ok',
    danger: 'border-danger/40 bg-danger/10 text-danger',
    warn: 'border-warn/40 bg-warn/10 text-warn',
    info: 'border-line bg-raised text-fg',
  }[tone]
  return (
    <p role={tone === 'danger' ? 'alert' : 'status'} className={`rounded-control border px-3 py-2 text-xs ${styles}`}>
      {children}
    </p>
  )
}
