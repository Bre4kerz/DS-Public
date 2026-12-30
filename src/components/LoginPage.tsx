import { useState, useCallback } from 'react'
import { useAuth } from '../contexts/AuthContext'
import { ArrowLeft, Fingerprint, Loader2, LogIn, Mail, Monitor } from 'lucide-react'
import { passkeyErrorMessage, passkeysSupported } from '../lib/passkeys'
import { Notice } from './dashboard/Modal'
import AuthLayout from './AuthLayout'

const isEmail = (value: string) => /^\S+@\S+\.\S+$/.test(value.trim())

export default function LoginPage() {
  const { signIn, signInWithMicrosoft, signInWithPasskey, sendPasswordReset } = useAuth()
  const [mode, setMode] = useState<'signin' | 'forgot'>('signin')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [staySignedIn, setStaySignedIn] = useState(false)
  const [error, setError] = useState('')
  const [sentTo, setSentTo] = useState('')
  const [loading, setLoading] = useState(false)

  const switchMode = (next: 'signin' | 'forgot') => {
    setMode(next)
    setError('')
    setSentTo('')
  }

  const handleSubmit = useCallback(async (e: React.FormEvent) => {
    e.preventDefault()
    // Native validation bubbles follow the OS language, so validate here in English.
    if (!email.trim() || !password) {
      setError('Enter your email and password.')
      return
    }
    if (!isEmail(email)) {
      setError('Enter a valid email address, for example name@company.com.')
      return
    }
    setError('')
    setLoading(true)

    const { error } = await signIn(email, password, staySignedIn)

    if (error) setError(error.message)

    setLoading(false)
  }, [email, password, staySignedIn, signIn])

  const handleReset = useCallback(async (e: React.FormEvent) => {
    e.preventDefault()
    if (!isEmail(email)) {
      setError('Enter the email you use to sign in, for example name@company.com.')
      return
    }
    setError('')
    setLoading(true)
    const { error } = await sendPasswordReset(email)
    if (error) setError(error.message)
    else setSentTo(email.trim())
    setLoading(false)
  }, [email, sendPasswordReset])

  const handlePasskey = useCallback(async () => {
    setError('')
    setLoading(true)
    const { error } = await signInWithPasskey(staySignedIn)
    if (error) setError(passkeyErrorMessage(error))
    setLoading(false)
  }, [signInWithPasskey, staySignedIn])

  const handleMicrosoft = useCallback(async () => {
    setError('')
    setLoading(true)

    const { error } = await signInWithMicrosoft()

    if (error) {
      setError(error.message)
      setLoading(false)
    }
  }, [signInWithMicrosoft])

  if (mode === 'forgot') {
    return (
      <AuthLayout title="Reset your password" description="We'll email you a link to choose a new password.">
        <form onSubmit={handleReset} className="mt-6 space-y-4" noValidate>
          {error && <Notice tone="danger">{error}</Notice>}
          {sentTo && (
            <Notice tone="ok">
              If {sentTo} has an account, a reset link is on its way. Open it soon; it expires after a while.
            </Notice>
          )}

          <div>
            <label htmlFor="reset-email" className="field-label">Email</label>
            <input
              id="reset-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              autoComplete="username"
              placeholder="name@company.com"
              className="field h-10"
            />
          </div>

          <button type="submit" disabled={loading} className="btn btn-primary h-10 w-full text-sm">
            {loading ? <Loader2 size={15} className="animate-spin" /> : <Mail size={15} />}
            {loading ? 'Sending…' : sentTo ? 'Send the link again' : 'Send reset link'}
          </button>
        </form>

        <button type="button" onClick={() => switchMode('signin')} className="btn btn-ghost mt-4 h-9 w-full text-sm">
          <ArrowLeft size={15} />
          Back to sign in
        </button>
      </AuthLayout>
    )
  }

  return (
    <AuthLayout title="Sign in" description="Use your dashboard email and password.">
      <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
        {error && <Notice tone="danger">{error}</Notice>}

        <div>
          <label htmlFor="login-email" className="field-label">Email</label>
          <input
            id="login-email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            autoComplete="username"
            placeholder="name@company.com"
            className="field h-10"
          />
        </div>

        <div>
          <div className="flex items-baseline justify-between gap-2">
            <label htmlFor="login-password" className="field-label">Password</label>
            <button type="button" onClick={() => switchMode('forgot')} className="text-xs font-medium text-accent hover:underline">
              Forgot password?
            </button>
          </div>
          <input
            id="login-password"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            autoComplete="current-password"
            className="field h-10"
          />
        </div>

        <label className="flex cursor-pointer select-none items-center gap-2 text-sm text-fg">
          <input
            type="checkbox"
            checked={staySignedIn}
            onChange={(e) => setStaySignedIn(e.target.checked)}
            className="h-4 w-4"
          />
          Stay signed in on this device
        </label>

        <button type="submit" disabled={loading} className="btn btn-primary h-10 w-full text-sm">
          {loading ? <Loader2 size={15} className="animate-spin" /> : <LogIn size={15} />}
          {loading ? 'Signing in…' : 'Sign in'}
        </button>
      </form>

      <div className="my-6 flex items-center gap-3 text-xs text-muted">
        <span className="h-px flex-1 bg-line" />
        or
        <span className="h-px flex-1 bg-line" />
      </div>

      {passkeysSupported() && (
        <button type="button" onClick={handlePasskey} disabled={loading} className="btn mb-2 h-10 w-full text-sm">
          <Fingerprint size={15} className="text-muted" />
          Sign in with passkey
        </button>
      )}

      <button
        type="button"
        onClick={handleMicrosoft}
        disabled
        aria-describedby="microsoft-unavailable"
        className="btn h-10 w-full text-sm"
      >
        <Monitor size={15} className="text-muted" />
        Continue with Microsoft
      </button>
      <p id="microsoft-unavailable" className="mt-2 text-center text-xs text-muted">Microsoft sign-in isn't available yet.</p>
    </AuthLayout>
  )
}
