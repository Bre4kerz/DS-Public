import { createContext, useContext, useEffect, useState, useRef, useCallback, type ReactNode } from 'react'
import { clearLocalSupabaseSession, supabase } from '../lib/supabase'
import type { User, Session } from '@supabase/supabase-js'

const INACTIVITY_TIMEOUT = 15 * 60 * 1000
const ACTIVITY_THROTTLE = 1000
const ACTIVITY_EVENTS = [
  'pointermove',
  'pointerdown',
  'keydown',
  'input',
  'change',
  'touchstart',
  'wheel',
  'scroll',
] as const
const ACTIVITY_LISTENER_OPTIONS: AddEventListenerOptions = { capture: true, passive: true }

function staySignedInKey(email: string) {
  return `cmdb-stay-signed-in:${email.trim().toLowerCase()}`
}

function readStaySignedIn(email: string | undefined) {
  return email ? localStorage.getItem(staySignedInKey(email)) === 'true' : false
}

interface AuthContextType {
  user: User | null
  session: Session | null
  loading: boolean
  signIn: (email: string, password: string, staySignedIn?: boolean) => Promise<{ error: Error | null }>
  signUp: (email: string, password: string) => Promise<{ error: Error | null }>
  signInWithMicrosoft: () => Promise<{ error: Error | null }>
  signInWithPasskey: (staySignedIn?: boolean) => Promise<{ error: Error | null }>
  /** True after opening the reset link from the email, until a new password is saved. */
  passwordRecovery: boolean
  sendPasswordReset: (email: string) => Promise<{ error: Error | null }>
  updatePassword: (password: string) => Promise<{ error: Error | null }>
  signOut: (reason?: 'manual' | 'inactivity') => Promise<void>
}

const AuthContext = createContext<AuthContextType | undefined>(undefined)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [session, setSession] = useState<Session | null>(null)
  const [loading, setLoading] = useState(true)
  const [staySignedIn, setStaySignedIn] = useState(false)
  // The reset link lands with #...type=recovery; Supabase also emits PASSWORD_RECOVERY,
  // but it can fire before the listener below is attached, so read the URL as well.
  const [passwordRecovery, setPasswordRecovery] = useState(() => window.location.hash.includes('type=recovery'))
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const lastTimerResetRef = useRef(0)
  const userRef = useRef<User | null>(null)
  // Leído dentro del setTimeout del timer de inactividad: evita depender solo del
  // cleanup del efecto (que corre un render después) para no cerrar sesión por una
  // carrera entre el login y que staySignedIn pase a true.
  const staySignedInRef = useRef(false)

  const signOut = useCallback(async (reason: 'manual' | 'inactivity' = 'manual') => {
    if (userRef.current) {
      const auditRequest = supabase.rpc('log_cmdb_auth_event', {
        p_action: reason === 'inactivity' ? 'inactivity_logout' : 'logout',
        p_metadata: { source: 'dashboard' },
      })
      await Promise.race([
        auditRequest,
        new Promise(resolve => window.setTimeout(resolve, 800)),
      ]).catch(() => undefined)
    }

    setSession(null)
    setUser(null)
    setPasswordRecovery(false)
    userRef.current = null

    const sdkSignOut = supabase.auth.signOut({ scope: 'local' })
    await Promise.race([
      sdkSignOut,
      new Promise(resolve => window.setTimeout(resolve, 1200)),
    ]).catch(() => undefined)

    // auth-js performs a network request even for local scope. If Safari loses
    // that request, it returns before clearing storage, so remove the same
    // browser keys explicitly as a final local fallback.
    clearLocalSupabaseSession()
  }, [])

  const resetTimer = useCallback(() => {
    lastTimerResetRef.current = Date.now()
    if (timerRef.current) clearTimeout(timerRef.current)
    timerRef.current = setTimeout(() => {
      // Se relee localStorage porque otra pestaña recibe SIGNED_IN antes de que la
      // pestaña del login guarde la preferencia, y su cierre afectaría a todas.
      if (staySignedInRef.current || readStaySignedIn(userRef.current?.email)) {
        console.warn('[auth] El timer de inactividad disparó con "stay signed in" activo; se ignora el cierre de sesión')
        return
      }
      signOut('inactivity')
    }, INACTIVITY_TIMEOUT)
  }, [signOut])

  const handleActivity = useCallback(() => {
    if (Date.now() - lastTimerResetRef.current < ACTIVITY_THROTTLE) return
    resetTimer()
  }, [resetTimer])

  useEffect(() => {
    staySignedInRef.current = staySignedIn
  }, [staySignedIn])

  // Start/stop inactivity timer based on session
  useEffect(() => {
    if (!user || staySignedIn) {
      if (timerRef.current) clearTimeout(timerRef.current)
      return
    }

    // Start timer and attach activity listeners
    resetTimer()
    ACTIVITY_EVENTS.forEach(eventName => {
      window.addEventListener(eventName, handleActivity, ACTIVITY_LISTENER_OPTIONS)
    })

    // ⬇️ NUEVO: Reiniciar timer al volver a la pestaña
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        resetTimer()
      }
    }
    document.addEventListener('visibilitychange', handleVisibility)

    return () => {
      if (timerRef.current) clearTimeout(timerRef.current)
      ACTIVITY_EVENTS.forEach(eventName => {
        window.removeEventListener(eventName, handleActivity, { capture: true })
      })
      document.removeEventListener('visibilitychange', handleVisibility)
    }
  }, [user, staySignedIn, resetTimer, handleActivity])

  useEffect(() => {
    const logSessionStart = async (activeSession: Session) => {
      const sessionMarker = `cmdb-login-audited:${activeSession.user.id}:${activeSession.expires_at ?? 'session'}`
      if (sessionStorage.getItem(sessionMarker)) return
      const { error } = await supabase.rpc('log_cmdb_auth_event', {
        p_action: 'login',
        p_metadata: {
          source: 'dashboard',
          provider: activeSession.user.app_metadata.provider ?? 'email',
        },
      })
      if (!error) sessionStorage.setItem(sessionMarker, 'true')
    }

    const syncStaySignedIn = (activeUser: User | null) => {
      setStaySignedIn(readStaySignedIn(activeUser?.email))
    }

    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session)
      setUser(session?.user ?? null)
      userRef.current = session?.user ?? null
      syncStaySignedIn(session?.user ?? null)
      if (session) void logSessionStart(session)
      setLoading(false)
    })

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT' && userRef.current) {
        // Diagnóstico temporal: el checkbox "stay signed in" solo evita el timer
        // de inactividad local; si esto se dispara con la pestaña abierta, el
        // cierre lo originó Supabase (refresh token inválido/expirado o un
        // límite de sesión configurado en el Dashboard), no el código de la app.
        const email = userRef.current.email
        console.warn('[auth] SIGNED_OUT recibido de Supabase mientras había un usuario activo', {
          at: new Date().toISOString(),
          staySignedIn: readStaySignedIn(email),
          hadUser: email,
        })
      }
      if (event === 'PASSWORD_RECOVERY') setPasswordRecovery(true)
      // ⬇️ NUEVO: Ignorar TOKEN_REFRESHED si el usuario no cambió
      if (event === 'TOKEN_REFRESHED') {
        const newUser = session?.user ?? null
        if (newUser?.id === userRef.current?.id) {
          // Solo actualizar la sesión, no el usuario (evita re-render)
          setSession(session)
          return
        }
      }

      const newUser = session?.user ?? null
      userRef.current = newUser
      setSession(session)
      setUser(newUser)
      syncStaySignedIn(newUser)
      if (event === 'SIGNED_IN' && session) void logSessionStart(session)
    })

    return () => subscription.unsubscribe()
  }, [])

  const saveStaySignedIn = (email: string, preference: boolean) => {
    if (preference) {
      localStorage.setItem(staySignedInKey(email), 'true')
    } else {
      localStorage.removeItem(staySignedInKey(email))
    }
    setStaySignedIn(preference)
  }

  const signIn = async (email: string, password: string, staySignedInPreference = false) => {
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    if (!error) saveStaySignedIn(email, staySignedInPreference)
    return { error }
  }

  const signUp = async (email: string, password: string) => {
    const { error } = await supabase.auth.signUp({ email, password })
    return { error }
  }

  const signInWithMicrosoft = async () => {
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'azure',
      options: {
        scopes: 'email profile openid',
        redirectTo: `${window.location.origin}/`,
      },
    })
    return { error }
  }

  // The email links back to this same site (allowed in Supabase Auth → Redirect URLs).
  const sendPasswordReset = async (email: string) => {
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${window.location.origin}/`,
    })
    return { error }
  }

  const updatePassword = async (password: string) => {
    const { error } = await supabase.auth.updateUser({ password })
    if (!error) {
      setPasswordRecovery(false)
      // Drop the recovery tokens from the address bar once they are used.
      window.history.replaceState(null, '', window.location.pathname)
    }
    return { error }
  }

  // Discoverable passkey: the browser lists this site's passkeys, no email needed. Only users
  // who already registered one (from the account menu) can sign in this way; it never creates accounts.
  const signInWithPasskey = async (staySignedInPreference = false) => {
    const { data, error } = await supabase.auth.signInWithPasskey()
    // The email is only known once the passkey is verified.
    const email = data?.user?.email ?? data?.session?.user.email
    if (!error && email) saveStaySignedIn(email, staySignedInPreference)
    return { error: error ?? null }
  }

  return (
    <AuthContext.Provider value={{ user, session, loading, signIn, signUp, signInWithMicrosoft, signInWithPasskey, passwordRecovery, sendPasswordReset, updatePassword, signOut }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used within an AuthProvider')
  return context
}
