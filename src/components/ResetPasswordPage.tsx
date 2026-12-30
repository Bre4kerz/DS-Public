import { useCallback, useState } from 'react'
import { KeyRound, Loader2 } from 'lucide-react'
import { useAuth } from '../contexts/AuthContext'
import { Notice } from './dashboard/Modal'
import AuthLayout from './AuthLayout'

const MIN_PASSWORD_LENGTH = 8

/** Shown after opening the password reset link from the email, before the dashboard. */
export default function ResetPasswordPage() {
  const { user, updatePassword, signOut } = useAuth()
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  const handleSubmit = useCallback(async (e: React.FormEvent) => {
    e.preventDefault()
    if (password.length < MIN_PASSWORD_LENGTH) {
      setError(`Use at least ${MIN_PASSWORD_LENGTH} characters.`)
      return
    }
    if (password !== confirmation) {
      setError('The two passwords do not match.')
      return
    }
    setError('')
    setSaving(true)
    const { error } = await updatePassword(password)
    if (error) {
      setError(error.message)
      setSaving(false)
    }
    // On success the context leaves recovery mode and the dashboard opens.
  }, [password, confirmation, updatePassword])

  return (
    <AuthLayout
      title="Set a new password"
      description={<>For <span className="font-medium text-fg">{user?.email}</span>. You'll stay signed in after saving it.</>}
    >
      <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
        {error && <Notice tone="danger">{error}</Notice>}

        <div>
          <label htmlFor="new-password" className="field-label">New password</label>
          <input
            id="new-password"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            minLength={MIN_PASSWORD_LENGTH}
            autoComplete="new-password"
            aria-describedby="new-password-hint"
            className="field h-10"
          />
          <p id="new-password-hint" className="mt-1 text-xs text-muted">At least {MIN_PASSWORD_LENGTH} characters.</p>
        </div>

        <div>
          <label htmlFor="confirm-password" className="field-label">Confirm new password</label>
          <input
            id="confirm-password"
            type="password"
            value={confirmation}
            onChange={(e) => setConfirmation(e.target.value)}
            required
            autoComplete="new-password"
            className="field h-10"
          />
        </div>

        <button type="submit" disabled={saving} className="btn btn-primary h-10 w-full text-sm">
          {saving ? <Loader2 size={15} className="animate-spin" /> : <KeyRound size={15} />}
          {saving ? 'Saving…' : 'Save new password'}
        </button>
      </form>

      <button type="button" onClick={() => void signOut()} disabled={saving} className="btn btn-ghost mt-4 h-9 w-full text-sm">
        Cancel and sign out
      </button>
    </AuthLayout>
  )
}
