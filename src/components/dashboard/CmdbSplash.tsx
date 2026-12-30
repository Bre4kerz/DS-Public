import { useEffect, useState } from 'react'
import logoImg from '../../assets/logo.png'

// Cosmetic only: this app has no real multi-stage load signal to drive these off,
// just the one Promise.all fetch in useCmdbData. The bar eases toward 92% on a timer
// and only jumps to 100% once the parent says the real fetch (or its error) landed.
const STEPS = [
  'Conectando a la base de datos…',
  'Autenticando sesión…',
  'Consultando clientes…',
  'Consultando activos y licencias…',
  'Cargando permisos…',
]
const MAX_SIMULATED_PROGRESS = 92
const TICK_MS = 220

// First-load splash while useCmdbData fetches; fades out once data (or an error) arrives.
export default function CmdbSplash({ fadingOut }: { fadingOut: boolean }) {
  const [progress, setProgress] = useState(4)
  const [stepIndex, setStepIndex] = useState(0)

  useEffect(() => {
    if (fadingOut) {
      setProgress(100)
      setStepIndex(STEPS.length - 1)
      return
    }
    const timer = setInterval(() => {
      setProgress(previous => {
        if (previous >= MAX_SIMULATED_PROGRESS) return previous
        const next = Math.min(MAX_SIMULATED_PROGRESS, previous + Math.random() * 6 + 2)
        setStepIndex(Math.min(STEPS.length - 1, Math.floor((next / MAX_SIMULATED_PROGRESS) * STEPS.length)))
        return next
      })
    }, TICK_MS)
    return () => clearInterval(timer)
  }, [fadingOut])

  return (
    <div
      role="status"
      aria-label="Loading dashboard"
      className={`glass-bar fixed inset-0 z-50 flex flex-col items-center justify-center gap-6 transition-opacity duration-500 ${
        fadingOut ? 'pointer-events-none opacity-0' : 'opacity-100'
      }`}
    >
      <div className="flex flex-col items-center gap-6" style={{ transform: 'scale(1.15)' }}>
        <div className="relative flex items-center justify-center">
          <img src={logoImg} alt="DS" className="app-logo relative h-12 w-auto object-contain" />
        </div>

        <div className="w-56">
          <div className="h-1 w-full overflow-hidden rounded-full bg-raised">
            <div
              className="h-full rounded-full bg-accent transition-[width] duration-300 ease-out"
              style={{ width: `${progress}%` }}
            />
          </div>
          <p className="data mt-2 text-center text-muted">{fadingOut ? 'Listo' : STEPS[stepIndex]}</p>
        </div>
      </div>
    </div>
  )
}
