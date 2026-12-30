import { useState } from 'react'
import { Plus } from 'lucide-react'
import { supabase } from '../../../lib/supabase'
import type { CmdbRole } from '../permissions'
import CopyableValue from '../CopyableValue'
import { Notice } from '../Modal'

type Result = { email: string; created: boolean; link: string | null; problems: string[] }

/** Creates the Supabase account and its DS / Tik access in one step (superusers only). */
export default function NewUserForm({ onSaved }: { onSaved: () => Promise<void> }) {
  const [email, setEmail] = useState('')
  const [name, setName] = useState('')
  const [dsRole, setDsRole] = useState<CmdbRole>('viewer')
  const [tikArea, setTikArea] = useState('')
  const [tikRole, setTikRole] = useState('agent')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [result, setResult] = useState<Result | null>(null)

  const save = async () => {
    setSaving(true)
    setError('')
    setResult(null)
    try {
      const { data, error: requestError } = await supabase.functions.invoke('create-user', {
        body: {
          email,
          name,
          dsRole,
          tik: tikArea ? { area: tikArea, role: tikRole } : null,
        },
      })
      if (requestError) throw requestError
      if (data.error) throw new Error(data.error)
      setResult({ ...data, email: email.trim() })
      setEmail('')
      setName('')
      await onSaved()
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : String(saveError))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-3">
      <form className="grid gap-2 sm:grid-cols-6" onSubmit={event => { event.preventDefault(); void save() }}>
        <label className="space-y-1 text-xs text-muted sm:col-span-3">
          Email
          <input type="email" required value={email} onChange={event => setEmail(event.target.value)} placeholder="name@company.com" className="field w-full" />
        </label>
        <label className="space-y-1 text-xs text-muted sm:col-span-3">
          Name
          <input required value={name} onChange={event => setName(event.target.value)} className="field w-full" />
        </label>
        <label className="space-y-1 text-xs text-muted sm:col-span-2">
          DS access
          <select value={dsRole} onChange={event => setDsRole(event.target.value as CmdbRole)} className="field w-full cursor-pointer">
            <option value="viewer">Viewer</option>
            <option value="admin">Admin</option>
            <option value="superuser">Superuser</option>
          </select>
        </label>
        <label className="space-y-1 text-xs text-muted sm:col-span-2">
          Tik team
          <select value={tikArea} onChange={event => setTikArea(event.target.value)} className="field w-full cursor-pointer">
            <option value="">Don’t add</option>
            <option value="servers">Servers</option>
            <option value="helpdesk">Helpdesk</option>
          </select>
        </label>
        <label className="space-y-1 text-xs text-muted sm:col-span-2">
          Tik role
          <select value={tikRole} disabled={!tikArea} onChange={event => setTikRole(event.target.value)} className="field w-full cursor-pointer disabled:opacity-50">
            <option value="agent">Agent</option>
            <option value="supervisor">Supervisor</option>
            <option value="viewer">Screen (TV)</option>
          </select>
        </label>
        <button type="submit" disabled={saving} className="btn btn-primary h-9 sm:col-span-6 sm:justify-self-end">
          <Plus size={14} />
          {saving ? 'Saving…' : 'Add user'}
        </button>
      </form>

      {error && <Notice tone="danger">{error}</Notice>}
      {result && result.problems.length > 0 && <Notice tone="danger">{result.email}: {result.problems.join(' · ')}</Notice>}
      {result && !result.created && result.problems.length === 0 && (
        <Notice tone="ok">{result.email} already had an account. Its password and any DS role it had stay the same; change the role in the list below.</Notice>
      )}
      {result?.link && (
        <div className="space-y-1.5">
          <Notice tone="ok">Account created for {result.email}. Send this link to set the password. It works once and expires soon.</Notice>
          <div className="flex"><CopyableValue value={result.link} label="password link" /></div>
        </div>
      )}
    </div>
  )
}
