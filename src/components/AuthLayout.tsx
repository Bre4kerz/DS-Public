import type { ReactNode } from 'react'
import logoImg from '../assets/logo.png'
import BorderGlow from './BorderGlow'
import LiquidGlass from './glass/LiquidGlass'
import { useDocumentTheme } from '../hooks/useDocumentTheme'

// Glow follows the pointer along the card edge; colors match the accent and the backdrop bands.
const GLOW_COLORS = ['rgb(106 205 238)', 'rgb(29 120 150)', 'rgb(20 150 200)']

/**
 * Shell shared by every signed-out screen (sign in, password reset): the brand panel on
 * the left and the liquid-glass card on the right.
 */
export default function AuthLayout({ title, description, children }: {
  title: string
  description: ReactNode
  children: ReactNode
}) {
  const theme = useDocumentTheme()

  return (
    <div className="grid min-h-[100dvh] text-fg lg:grid-cols-[minmax(0,1fr)_minmax(420px,520px)]">
      <section className="relative hidden flex-col justify-center gap-9 p-10 pb-48 lg:flex xl:pl-24">
        <img src={logoImg} alt="DS" className="app-logo w-full max-w-[380px]" />
        <div className="max-w-md">
          <h1 className="text-[28px] font-semibold leading-tight text-fg">Services dashboard</h1>
          <p className="mt-2 text-[15px] leading-relaxed text-muted">
            Client infrastructure, access and license renewals in one place.
          </p>
        </div>
        <p className="absolute bottom-10 text-xs text-muted">Developed by Federico Arredondo, 2026</p>
      </section>

      <main className="flex items-center justify-center px-4 py-10 sm:px-10">
        <LiquidGlass className="w-full max-w-sm" bezel={20} refraction={14} blur={20}>
          <BorderGlow
            className="w-full"
            backgroundColor="transparent"
            borderRadius={10}
            glowColor="195 80 67"
            glowRadius={36}
            glowIntensity={1.1}
            edgeSensitivity={28}
            coneSpread={25}
            colors={GLOW_COLORS}
            surface={theme}
            animated
          >
            <div className="p-6 sm:p-8">
              <img src={logoImg} alt="DS" className="app-logo mb-8 h-9 w-auto object-contain lg:hidden" />
              {/* The brand panel's h1 is hidden below lg, so this heading becomes the page h1 there. */}
              <h2 className="text-xl font-semibold text-fg max-lg:hidden">{title}</h2>
              <h1 className="text-xl font-semibold text-fg lg:hidden">{title}</h1>
              <p className="mt-1 text-sm text-muted">{description}</p>

              {children}

              <p className="mt-10 text-center text-xs text-muted lg:hidden">Developed by Federico Arredondo, 2026</p>
            </div>
          </BorderGlow>
        </LiquidGlass>
      </main>
    </div>
  )
}
