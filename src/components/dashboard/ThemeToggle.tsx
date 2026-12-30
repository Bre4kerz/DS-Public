import { useEffect, useState } from 'react'
import { Moon, Sun } from 'lucide-react'

type ThemeMode = 'dark' | 'light'

export default function ThemeToggle({ userId }: { userId: string }) {
  const [theme, setTheme] = useState<ThemeMode>(() =>
    localStorage.getItem(`cmdb-theme:${userId}`) === 'light' ? 'light' : 'dark',
  )
  useEffect(() => {
    document.documentElement.dataset.theme = theme
    localStorage.setItem(`cmdb-theme:${userId}`, theme)
    // Read by the inline script in index.html so the next load starts in this theme.
    localStorage.setItem('cmdb-theme:last', theme)
    return () => {
      delete document.documentElement.dataset.theme
    }
  }, [theme, userId])

  const next = theme === 'dark' ? 'light' : 'dark'
  return (
    <button
      type="button"
      aria-label={`Switch to ${next} mode`}
      title={`Switch to ${next} mode`}
      onClick={() => setTheme(next)}
      className="btn-icon"
    >
      {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
    </button>
  )
}
