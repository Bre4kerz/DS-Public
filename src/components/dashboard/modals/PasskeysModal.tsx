import { useCallback, useEffect, useState } from 'react'
import { Fingerprint, KeyRound, Plus, Trash2 } from 'lucide-react'
import { supabase } from '../../../lib/supabase'
import Modal, { Notice } from '../Modal'
import { passkeyErrorMessage, passkeysSupported } from '../../../lib/passkeys'

type Passkey = { id: string; friendly_name?: string; created_at: string; last_used_at?: string }

const formatDate = (iso: string) => new Date(iso).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' })

/** The signed-in user's own passkeys: list, add (this device or a phone) and remove. */
export default function PasskeysModal({ onClose }: { onClose: () => void }) {
  const [passkeys, setPasskeys] = useState<Passkey[]>([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [confirmingId, setConfirmingId] = useState<string | null>(null)
  const supported = passkeysSupported()

  const load = useCallback(async () => {
    setLoading(true)
    const { data, error: listError } = await supabase.auth.passkey.list()
    if (listError) setError(passkeyErrorMessage(listError))
    else setPasskeys(data ?? [])
    setLoading(false)
  }, [])

  useEffect(() => { void load() }, [load])

  const add = async () => {
    setBusy(true)
    setError('')
    setNotice('')
    const { error: registerError } = await supabase.auth.registerPasskey()
    if (registerError) {
      const message = passkeyErrorMessage(registerError)
      if (message) setError(message)
    } else {
      setNotice('Passkey added. Next time, use "Sign in with passkey" on the login page.')
      await load()
    }
    setBusy(false)
  }

  const remove = async (passkeyId: string) => {
    setBusy(true)
    setError('')
    setNotice('')
    const { error: deleteError } = await supabase.auth.passkey.delete({ passkeyId })
    if (deleteError) setError(passkeyErrorMessage(deleteError))
    else await load()
    setConfirmingId(null)
    setBusy(false)
  }

  return (
    <Modal
      title="Passkeys"
      subtitle="Sign in with your fingerprint, face, PIN or phone instead of a password"
      icon={<Fingerprint size={16} />}
      onClose={onClose}
      footer={
        <>
          <button type="button" onClick={onClose} className="btn">Close</button>
          <button type="button" onClick={() => void add()} disabled={busy || !supported} className="btn btn-primary">
            <Plus size={14} />
            Add a passkey
          </button>
        </>
      }
    >
      <div className="space-y-4">
        {!supported && <Notice tone="danger">This browser does not support passkeys.</Notice>}
        {error && <Notice tone="danger">{error}</Notice>}
        {notice && <Notice tone="ok">{notice}</Notice>}

        {loading ? (
          <div className="h-16 animate-pulse rounded-control bg-raised/60" aria-hidden="true" />
        ) : passkeys.length === 0 ? (
          <p className="rounded-control border border-dashed border-line px-4 py-6 text-center text-sm text-muted">
            You have no passkeys yet. Add one from this computer, or choose your phone in the browser prompt.
          </p>
        ) : (
          <ul className="divide-y divide-line rounded-control border border-line">
            {passkeys.map(passkey => (
              <li key={passkey.id} className="flex items-center gap-3 px-3 py-2.5">
                <KeyRound size={16} className="flex-shrink-0 text-muted" aria-hidden="true" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-fg">{passkey.friendly_name || 'Passkey'}</span>
                  <span className="block text-xs text-muted">
                    Added {formatDate(passkey.created_at)}, {passkey.last_used_at ? `last used ${formatDate(passkey.last_used_at)}` : 'not used yet'}
                  </span>
                </span>
                {confirmingId === passkey.id ? (
                  <span className="flex items-center gap-1">
                    <button type="button" onClick={() => setConfirmingId(null)} disabled={busy} className="btn btn-ghost h-7 px-2 text-xs">Cancel</button>
                    <button type="button" onClick={() => void remove(passkey.id)} disabled={busy} className="btn h-7 px-2 text-xs text-danger">Remove</button>
                  </span>
                ) : (
                  <button type="button" onClick={() => setConfirmingId(passkey.id)} disabled={busy} className="btn-icon" aria-label={`Remove ${passkey.friendly_name || 'passkey'}`}>
                    <Trash2 size={14} />
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}

        <p className="text-xs text-muted">
          Your passkeys work in both DS and Tik. Your password keeps working too.
        </p>
      </div>
    </Modal>
  )
}
