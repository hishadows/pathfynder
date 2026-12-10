import { useCallback, useState } from 'react'

export type Theme = 'light' | 'dark'

const KEY = 'hq_theme'

function current(): Theme {
  return document.documentElement.classList.contains('light') ? 'light' : 'dark'
}

function apply(t: Theme, save: boolean) {
  const el = document.documentElement
  el.classList.remove('light', 'dark')
  el.classList.add(t)
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', t === 'light' ? '#F4F6FA' : '#080c14')
  if (save) { try { localStorage.setItem(KEY, t) } catch { /* ignore */ } }
}

/** Current theme + toggle. The initial class is set by the inline script in admin.html. */
export function useTheme(): { theme: Theme; toggle: () => void } {
  const [theme, setTheme] = useState<Theme>(current)
  const toggle = useCallback(() => setTheme((t) => {
    const next: Theme = t === 'light' ? 'dark' : 'light'
    apply(next, true) // saved only when the user picks; first visit keeps following the system
    return next
  }), [])
  return { theme, toggle }
}
