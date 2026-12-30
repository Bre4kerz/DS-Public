import { useState } from 'react'
import { AlertTriangle, History, Pencil, RefreshCw } from 'lucide-react'
import type { CmdbItem, ItemHistory } from '../../../lib/supabase'
import Modal from '../Modal'
import { formatDateTime } from '../../../lib/format'

export function ConfirmDialog({ title, message, detail, confirmLabel, cancelLabel = 'Cancel', tone = 'danger', focusCancel = tone === 'danger', layer, onConfirm, onCancel }: {
  title: string
  message: string
  detail?: string
  confirmLabel: string
  cancelLabel?: string
  /** Start on Cancel so a stray Enter can't confirm. Defaults to true for destructive actions. */
  focusCancel?: boolean
  tone?: 'danger' | 'primary'
  layer?: 'base' | 'top'
  onConfirm: () => void | Promise<void>
  onCancel: () => void
}) {
  const [busy, setBusy] = useState(false)
  return (
    <Modal
      title={title}
      icon={tone === 'danger' ? <AlertTriangle size={18} className="text-danger" /> : undefined}
      size="sm"
      layer={layer}
      onClose={() => { if (!busy) onCancel() }}
      footer={
        <>
          <button type="button" onClick={onCancel} disabled={busy} autoFocus={focusCancel} className="btn">{cancelLabel}</button>
          <button
            type="button"
            autoFocus={!focusCancel}
            disabled={busy}
            onClick={async () => {
              setBusy(true)
              try {
                await onConfirm()
              } finally {
                setBusy(false)
              }
            }}
            className={`btn ${tone === 'danger' ? 'btn-danger' : 'btn-primary'}`}
          >
            {busy && <RefreshCw size={13} className="animate-spin" />}
            {confirmLabel}
          </button>
        </>
      }
    >
      <p className="text-sm text-fg">{message}</p>
      {detail && <p className="mt-2 text-xs text-muted">{detail}</p>}
    </Modal>
  )
}

export function EditClientModal({ name, onNameChange, saving, onSave, onClose }: {
  name: string
  onNameChange: (value: string) => void
  saving: boolean
  onSave: () => void
  onClose: () => void
}) {
  return (
    <Modal
      title="Rename client"
      icon={<Pencil size={16} />}
      size="sm"
      onClose={onClose}
      footer={
        <>
          <button type="button" onClick={onClose} className="btn">Cancel</button>
          <button type="button" onClick={onSave} disabled={!name.trim() || saving} className="btn btn-primary">
            {saving && <RefreshCw size={13} className="animate-spin" />}
            Save name
          </button>
        </>
      }
    >
      <label htmlFor="client-name" className="field-label">Client name</label>
      <input
        id="client-name"
        type="text"
        value={name}
        onChange={event => onNameChange(event.target.value)}
        onKeyDown={event => { if (event.key === 'Enter') onSave() }}
        className="field"
        autoFocus
      />
    </Modal>
  )
}

const formatValue = (value: unknown) => {
  const text = value === null || value === undefined ? '' : String(value)
  return text || '(empty)'
}

export function HistoryModal({ item, history, loading, onClose }: {
  item: CmdbItem
  history: ItemHistory[]
  loading: boolean
  onClose: () => void
}) {
  return (
    <Modal
      title="Change history"
      subtitle={item.name}
      icon={<History size={16} />}
      onClose={onClose}
      bodyClassName="p-0"
    >
      {loading ? (
        <div className="flex justify-center py-10"><RefreshCw size={18} className="animate-spin text-muted" /></div>
      ) : history.length === 0 ? (
        <p className="py-10 text-center text-sm text-muted">No changes recorded for this record yet.</p>
      ) : (
        <ol className="divide-y divide-line">
          {history.map(entry => (
            <li key={entry.id} className="px-5 py-3">
              <div className="mb-1.5 flex flex-wrap items-baseline justify-between gap-2">
                <span className="text-xs font-medium text-fg">{entry.user_email}</span>
                <time className="data text-muted" dateTime={entry.changed_at}>{formatDateTime(entry.changed_at)}</time>
              </div>
              <dl className="space-y-1">
                {Object.entries(entry.changes).map(([field, change]) => (
                  <div key={field} className="grid grid-cols-[120px_minmax(0,1fr)] gap-2 text-xs">
                    <dt className="truncate text-muted">{field.replace(/_/g, ' ')}</dt>
                    <dd className="min-w-0 break-words">
                      <span className="text-muted line-through">{formatValue(change.from)}</span>
                      <span className="mx-1.5 text-muted" aria-label="changed to">to</span>
                      <span className="text-fg">{formatValue(change.to)}</span>
                    </dd>
                  </div>
                ))}
              </dl>
            </li>
          ))}
        </ol>
      )}
    </Modal>
  )
}
