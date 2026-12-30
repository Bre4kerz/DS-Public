import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { Globe, Pencil, Plus } from 'lucide-react'
import {
  type ClientDomainCredentials,
  getClientDomainCredentials,
  revealClientDomainPassword,
  saveClientDomainCredentials,
} from '../../lib/supabase'
import CopyableValue from './CopyableValue'
import Modal, { Notice } from './Modal'
import RevealableSecret from './RevealableSecret'

function DomainField({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 items-center gap-2">
      <span className="flex-shrink-0 text-xs text-muted">{label}</span>
      <span className="min-w-0">{children}</span>
    </div>
  )
}

function EditDomainModal({ clientId, clientName, current, onClose, onSaved }: {
  clientId: string
  clientName: string
  current: ClientDomainCredentials | null
  onClose: () => void
  onSaved: () => void
}) {
  const [domain, setDomain] = useState(current?.domain ?? '')
  const [username, setUsername] = useState(current?.username ?? '')
  const [password, setPassword] = useState('')
  const [clearPassword, setClearPassword] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const save = async () => {
    setSaving(true)
    setError('')
    try {
      await saveClientDomainCredentials(clientId, {
        domain,
        username,
        password: clearPassword ? '' : password ? password : undefined,
      })
      onSaved()
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Could not save the domain credentials')
      setSaving(false)
    }
  }

  return (
    <Modal
      title="Domain credentials"
      subtitle={clientName}
      icon={<Globe size={18} />}
      closeOnBackdrop={false}
      onClose={() => { if (!saving) onClose() }}
      footer={
        <>
          <button type="button" onClick={onClose} disabled={saving} className="btn">Cancel</button>
          <button type="button" onClick={() => void save()} disabled={saving} className="btn btn-primary">
            {saving ? 'Saving…' : 'Save credentials'}
          </button>
        </>
      }
    >
      <div className="space-y-4">
        <div>
          <label className="field-label" htmlFor="domain-name">Domain</label>
          <input id="domain-name" value={domain} onChange={event => setDomain(event.target.value)} autoComplete="off" placeholder="corp.example.com" className="field font-mono" />
        </div>
        <div>
          <label className="field-label" htmlFor="domain-user">User</label>
          <input id="domain-user" value={username} onChange={event => setUsername(event.target.value)} autoComplete="off" placeholder="administrator" className="field font-mono" />
        </div>
        <div>
          <label className="field-label" htmlFor="domain-password">Password</label>
          <input
            id="domain-password"
            type={showPassword ? 'text' : 'password'}
            value={password}
            onChange={event => { setPassword(event.target.value); setClearPassword(false) }}
            autoComplete="new-password"
            placeholder={current?.hasPassword ? 'Leave empty to keep the current password' : ''}
            disabled={clearPassword}
            className="field font-mono disabled:opacity-50"
          />
          <div className="mt-2 flex flex-wrap items-center gap-4 text-xs text-muted">
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={showPassword} onChange={event => setShowPassword(event.target.checked)} />
              Show password
            </label>
            {current?.hasPassword && (
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={clearPassword}
                  onChange={event => { setClearPassword(event.target.checked); if (event.target.checked) setPassword('') }}
                />
                Remove stored password
              </label>
            )}
          </div>
        </div>
        <p className="text-xs text-muted">
          The password is stored encrypted in Supabase Vault. Every reveal and change is recorded in the audit log.
        </p>
        {error && <Notice tone="danger">{error}</Notice>}
      </div>
    </Modal>
  )
}

export default function ClientDomainCard({ clientId, clientName, canEdit }: {
  clientId: string
  clientName: string
  canEdit: boolean
}) {
  const [info, setInfo] = useState<ClientDomainCredentials | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [editing, setEditing] = useState(false)
  const [version, setVersion] = useState(0)

  useEffect(() => {
    let active = true
    setLoading(true)
    setError('')
    getClientDomainCredentials(clientId)
      .then(data => {
        if (active) setInfo(data)
      })
      .catch(loadError => {
        if (!active) return
        setInfo(null)
        setError(loadError instanceof Error ? loadError.message : 'Could not load the domain credentials')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [clientId, version])

  const handleSaved = useCallback(() => {
    setEditing(false)
    setVersion(current => current + 1)
  }, [])

  const isEmpty = !info || (!info.domain && !info.username && !info.hasPassword)

  if (loading) {
    return <div className="h-11 animate-pulse rounded-control bg-raised/60" aria-hidden="true" />
  }

  if (error) {
    return (
      <p className="flex flex-wrap items-center gap-2 text-xs text-muted">
        Couldn't load domain access: {error}
        <button type="button" onClick={() => setVersion(current => current + 1)} className="font-medium text-accent hover:underline">Retry</button>
      </p>
    )
  }

  if (isEmpty && !canEdit) return null

  return (
    <>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-line pt-3">
        <span className="flex items-center gap-1.5 text-xs font-medium text-fg">
          <Globe size={14} className="text-muted" aria-hidden="true" />
          Domain access
        </span>

        {isEmpty ? (
          <span className="text-xs text-muted">No domain credentials for this client yet.</span>
        ) : (
          <>
            <DomainField label="Domain">
              <CopyableValue value={info?.domain ?? ''} label="domain" />
            </DomainField>
            <DomainField label="User">
              <CopyableValue value={info?.username ?? ''} label="user" />
            </DomainField>
            <DomainField label="Password">
              <RevealableSecret label="domain password" hasValue={info?.hasPassword ?? false} reveal={() => revealClientDomainPassword(clientId)} resetKey={clientId} />
            </DomainField>
          </>
        )}

        {canEdit && (
          <button
            type="button"
            onClick={() => setEditing(true)}
            className="btn btn-ghost ml-auto h-7 px-2 text-xs"
            title={isEmpty ? 'Add domain credentials' : 'Edit domain credentials'}
          >
            {isEmpty ? <Plus size={13} /> : <Pencil size={13} />}
            {isEmpty ? 'Add' : 'Edit'}
          </button>
        )}
      </div>

      {editing && (
        <EditDomainModal
          clientId={clientId}
          clientName={clientName}
          current={info}
          onClose={() => setEditing(false)}
          onSaved={handleSaved}
        />
      )}
    </>
  )
}
