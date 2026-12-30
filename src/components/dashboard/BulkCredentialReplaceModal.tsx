import { useState } from 'react'
import { CheckCircle2, KeyRound } from 'lucide-react'
import { bulkReplaceCredentials, type CredentialBulkField } from '../../lib/supabase'
import Modal, { Notice } from './Modal'
import { categoryLabel } from './categoryIcons'

const BULK_CREDENTIAL_FIELDS: Array<{ value: CredentialBulkField; label: string }> = [
  { value: 'password', label: 'Password' },
  { value: 'alternative_password', label: 'Alternate password' },
  { value: 'username', label: 'User' },
  { value: 'alternative_username', label: 'Alternate user' },
]

export default function BulkCredentialReplaceModal({ clientId, clientName, category, onClose, onCompleted }: {
  clientId: string
  clientName: string
  category: string
  onClose: () => void
  onCompleted: () => void | Promise<void>
}) {
  const [field, setField] = useState<CredentialBulkField>('password')
  const [oldValue, setOldValue] = useState('')
  const [newValue, setNewValue] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [showValues, setShowValues] = useState(false)
  const [previewCount, setPreviewCount] = useState<number | null>(null)
  const [updatedCount, setUpdatedCount] = useState<number | null>(null)
  const [working, setWorking] = useState(false)
  const [error, setError] = useState('')
  const isPasswordField = field === 'password' || field === 'alternative_password'
  const valuesValid = oldValue.length > 0
    && newValue.length > 0
    && oldValue !== newValue
    && newValue === confirmation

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
      const count = await bulkReplaceCredentials({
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
        setConfirmation('')
        setPreviewCount(null)
        await onCompleted()
      }
    } catch (replacementError) {
      setError(replacementError instanceof Error ? replacementError.message : 'Could not replace credentials')
    } finally {
      setWorking(false)
    }
  }

  const inputType = isPasswordField && !showValues ? 'password' : 'text'
  const fieldLabel = BULK_CREDENTIAL_FIELDS.find(option => option.value === field)?.label.toLowerCase() ?? 'value'

  return (
    <Modal
      title="Replace credentials"
      subtitle={`${clientName}, ${categoryLabel(category)}`}
      icon={<KeyRound size={16} />}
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
          <button
            type="button"
            onClick={() => void runReplacement(false)}
            disabled={!valuesValid || working || !previewCount}
            className="btn btn-primary"
          >
            {working && previewCount !== null
              ? 'Replacing…'
              : previewCount
                ? `Replace in ${previewCount} ${previewCount === 1 ? 'record' : 'records'}`
                : 'Replace'}
          </button>
        </>
      )}
    >
      {updatedCount !== null ? (
        <div className="py-4 text-center">
          <CheckCircle2 size={26} className="mx-auto text-ok" />
          <p className="mt-2 text-sm font-medium text-fg">Credentials replaced</p>
          <p className="mt-1 text-sm text-muted">{updatedCount} {updatedCount === 1 ? 'record was' : 'records were'} updated.</p>
        </div>
      ) : (
        <div className="space-y-4">
          <div>
            <label htmlFor="bulk-cred-field" className="field-label">Field to replace</label>
            <select
              id="bulk-cred-field"
              value={field}
              onChange={event => {
                setField(event.target.value as CredentialBulkField)
                setOldValue('')
                setNewValue('')
                setConfirmation('')
                resetPreview()
              }}
              className="field cursor-pointer"
            >
              {BULK_CREDENTIAL_FIELDS.map(option => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>
          </div>

          {[{
            id: 'bulk-cred-old', label: `Current ${fieldLabel}`, value: oldValue, setter: setOldValue, autoComplete: 'current-password',
          }, {
            id: 'bulk-cred-new', label: `New ${fieldLabel}`, value: newValue, setter: setNewValue, autoComplete: 'new-password',
          }, {
            id: 'bulk-cred-confirm', label: `Repeat new ${fieldLabel}`, value: confirmation, setter: setConfirmation, autoComplete: 'new-password',
          }].map(input => (
            <div key={input.id}>
              <label htmlFor={input.id} className="field-label">{input.label}</label>
              <input
                id={input.id}
                type={inputType}
                value={input.value}
                onChange={event => {
                  input.setter(event.target.value)
                  resetPreview()
                }}
                // Client secrets: keep the browser and password managers out of these fields.
                autoComplete={isPasswordField ? 'new-password' : 'off'}
                data-1p-ignore
                data-lpignore="true"
                data-bwignore
                aria-invalid={input.id === 'bulk-cred-confirm' && confirmation !== '' && confirmation !== newValue ? true : undefined}
                aria-describedby={input.id === 'bulk-cred-confirm' && confirmation !== '' && confirmation !== newValue ? 'bulk-cred-mismatch' : undefined}
                className="field font-mono"
              />
            </div>
          ))}

          {isPasswordField && (
            <label className="flex items-center gap-2 text-xs text-muted">
              <input type="checkbox" checked={showValues} onChange={event => setShowValues(event.target.checked)} />
              Show values
            </label>
          )}

          {confirmation && confirmation !== newValue && (
            <p id="bulk-cred-mismatch" className="text-xs text-danger">The new values don't match.</p>
          )}
          {oldValue && newValue && oldValue === newValue && (
            <p className="text-xs text-warn">The new value must be different from the current one.</p>
          )}
          {error && <Notice tone="danger">{error}</Notice>}
          {previewCount !== null && (
            <Notice tone={previewCount > 0 ? 'warn' : 'info'}>
              {previewCount > 0
                ? `${previewCount} ${previewCount === 1 ? 'record matches' : 'records match'} exactly. Check the scope before replacing.`
                : 'No record in this client and category matches exactly.'}
            </Notice>
          )}

          <p className="text-xs text-muted">
            Only exact matches in this client and category change. Passwords stay encrypted in Supabase Vault.
          </p>
        </div>
      )}
    </Modal>
  )
}
