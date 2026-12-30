import { lazy, Suspense, useEffect } from 'react'
import { AuthProvider, useAuth } from './contexts/AuthContext'
import GlassBackdrop from './components/glass/GlassBackdrop'

const LoginPage = lazy(() => import('./components/LoginPage'))
const DashboardCMDB = lazy(() => import('./components/DashboardCMDB'))
const ResetPasswordPage = lazy(() => import('./components/ResetPasswordPage'))

function LoadingScreen() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-bg" role="status" aria-label="Loading">
      <div className="h-6 w-6 animate-spin rounded-full border-2 border-accent border-t-transparent" />
    </div>
  )
}

function AppContent() {
  const { user, loading, passwordRecovery } = useAuth()

  // Prefetch the dashboard chunk while the login page is up, so signing in doesn't
  // have to wait on a fresh download and flash the generic Suspense fallback.
  useEffect(() => {
    if (!loading && !user) void import('./components/DashboardCMDB')
  }, [loading, user])

  if (loading) {
    return <LoadingScreen />
  }

  return (
    <Suspense fallback={<LoadingScreen />}>
      {!user ? <LoginPage /> : passwordRecovery ? <ResetPasswordPage /> : <DashboardCMDB />}
    </Suspense>
  )
}

export default function App() {
  return (
    <AuthProvider>
      <GlassBackdrop />
      <AppContent />
    </AuthProvider>
  )
}
