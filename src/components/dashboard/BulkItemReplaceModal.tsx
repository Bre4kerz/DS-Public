import { useState } from 'react'
import { ArrowUpDown, CheckCircle2 } from 'lucide-react'
import { bulkReplaceItemField, type ItemBulkField } from '../../lib/supabase'
import Modal, { Notice } from './Modal'
import { categoryLabel } from './categoryIcons'
import { RENEWAL_PROCESS_STEPS, renewalStepLabel } from './renewalSteps'

const BULK_ITEM_FIELDS: Array<{ value: ItemBulkField; label: string }> = [
  { value: 'item_type', label: 'Type' },
  { value: 'domain_version', label: 'Domain / version' },
  { value: 'role_use', label: 'Role / usage' },
  { value: 'vendor', label: 'Vendor' },
  { value: 'branch', label: 'Branch' },
  { value: 'ip', label: 'IP / ID' },
  { value: 'serial', label: 'Serial / license' },
  { value: 'email', label: 'Email' },
  { value: 'process', label: 'Renewal process' },
]

export default function BulkItemReplaceModal({ clientId, clientName, category, onClose, onCompleted }: {
  clientId: string
  clientName: string
  category: string
  onClose: () => void
  onCompleted: () => void | Promise<void>
}) {
  const [field, setField] = useState<ItemBulkField>('item_type')
  const [oldValue, setOldValue] = useState('')
  const [newValue, setNewValue] = useState('')
  const [clearConfirmed, setClearConfirmed] = useState(false)
  const [previewCount, setPreviewCount] = useState<number | null>(null)
  const [updatedCount, setUpdatedCount] = useState<number | null>(null)
  const [working, setWorking] = useState(false)
  const [error, setError] = useState('')
  const isClearing = oldValue.length > 0 && newValue.length === 0
  // Find matches is the safety step here, so plain fields don't ask to repeat the value.
  const valuesValid = oldValue !== newValue && (
    isClearing ? clearConfirmed : newValue.trim().length > 0
  )

  const resetPreview = () => {
    setPreviewCount(null)
    setUpdatedCount(null)
    setError('')
  }

  const runReplacement = async (preview: boolean) => {
    if (!valuesValid) return
    setWorking(true)
    setError('')
    try {
      const count = await bulkReplaceItemField({
        clientId,
        category,
        field,
        oldValue,
        newValue,
        preview,
      })
      if (preview) {
        setPreviewCount(count)
      } else {
        setUpdatedCount(count)
        setOldValue('')
        setNewValue('')
        setClearConfirmed(false)
        setPreviewCount(null)
        await onCompleted()
      }
    } catch (replacementError) {
      setError(replacementError instanceof Error ? replacementError.message : 'Could not update the records')
    } finally {
      setWorking(false)
    }
  }

  const recordWord = (count: number | null) => (count === 1 ? 'record' : 'records')

  return (
    <Modal
      title="Bulk edit records"
      subtitle={`${clientName}, ${categoryLabel(category)}`}
      icon={<ArrowUpDown size={16} />}
      closeOnBackdrop={false}
      onClose={() => { if (!working) onClose() }}
      footer={updatedCount !== null ? (
        <button type="button" onClick={onClose} className="btn btn-primary">Done</button>
      ) : (
        <>
          <button type="button" onClick={onClose} disabled={working} className="btn">Cancel</button>
          <button type="button" onClick={() => void runReplacement(true)} disabled={!valuesValid || working} className="btn">
            {working && previewCount === null ? 'Checking…' : 'Find matches'}
          </button>
          <button type="button" onClick={() => void runReplacement(false)} disabled={!valuesValid || working || !previewCount} className="btn btn-primary">
            {working && previewCount !== null
              ? (isClearing ? 'Clearing…' : 'Updating…')
              : previewCount
                ? `${isClearing ? 'Clear' : 'Update'} ${previewCount} ${recordWord(previewCount)}`
                : isClearing ? 'Clear' : 'Update'}
          </button>
        </>
      )}
    >
      {updatedCount !== null ? (
        <div className="py-4 text-center">
          <CheckCircle2 size={26} className="mx-auto text-ok" />
          <p className="mt-2 text-sm font-medium text-fg">Records updated</p>
          <p className="mt-1 text-sm text-muted">{updatedCount} {recordWord(updatedCount)} changed.</p>
        </div>
      ) : (
        <div className="space-y-4">
          <div>
            <label htmlFor="bulk-item-field" className="field-label">Field to change</label>
            <select
              id="bulk-item-field"
              value={field}
              onChange={event => {
                setField(event.target.value as ItemBulkField)
                setOldValue('')
                setNewValue('')
                        setClearConfirmed(false)
                resetPreview()
              }}
              className="field cursor-pointer"
            >
              {BULK_ITEM_FIELDS.map(option => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>
          </div>

          {[{
            id: 'bulk-item-old', label: 'Current value', helper: 'Leave empty to match records where this field is empty.', value: oldValue, setter: setOldValue,
          }, {
            id: 'bulk-item-new', label: 'New value', helper: '', value: newValue, setter: setNewValue,
          }].map(input => (
            <div key={input.id}>
              <label htmlFor={input.id} className="field-label">{input.label}</label>
              {field === 'process' ? (
                // Renewal steps are a fixed list, so offer them instead of free text.
                <select
                  id={input.id}
                  value={input.value}
                  onChange={event => {
                    input.setter(event.target.value)
                    setClearConfirmed(false)
                    resetPreview()
                  }}
                  className="field cursor-pointer"
                >
                  <option value="">{input.id === 'bulk-item-old' ? 'Not started (empty)' : 'Choose a step'}</option>
                  {RENEWAL_PROCESS_STEPS.map(step => <option key={step} value={step}>{renewalStepLabel(step)}</option>)}
                </select>
              ) : (
                <input
                  id={input.id}
                  type="text"
                  value={input.value}
                  onChange={event => {
                    input.setter(event.target.value)
                    setClearConfirmed(false)
                    resetPreview()
                  }}
                  autoComplete="off"
                  className="field"
                />
              )}
              {input.helper && <p className="mt-1 text-xs text-muted">{input.helper}</p>}
            </div>
          ))}

          {isClearing ? (
            <label className="flex items-start gap-2.5 rounded-control border border-warn/40 bg-warn/10 p-3 text-sm text-fg">
              <input
                type="checkbox"
                checked={clearConfirmed}
                onChange={event => {
                  setClearConfirmed(event.target.checked)
                  resetPreview()
                }}
                className="mt-0.5"
              />
              <span>
                <span className="block font-medium">Empty this field</span>
                <span className="block text-xs text-muted">This field is cleared on every matching record.</span>
              </span>
            </label>
          ) : null}

          {newValue && oldValue === newValue && (
            <p className="text-xs text-warn">The new value must be different from the current one.</p>
          )}
          {error && <Notice tone="danger">{error}</Notice>}
          {previewCount !== null && (
            <Notice tone={previewCount > 0 ? 'warn' : 'info'}>
              {previewCount > 0
                ? `${previewCount} ${previewCount === 1 ? 'record matches' : 'records match'} exactly. Check the scope before updating.`
                : 'No record in this client and category matches exactly.'}
            </Notice>
          )}

          <p className="text-xs text-muted">
            Only exact matches in this client and category change. Each change is added to the record's history.
          </p>
        </div>
      )}
    </Modal>
  )
}
