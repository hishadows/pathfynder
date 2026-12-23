export type ThemeMode = 'auto' | 'light' | 'dark'
const KEY = 'hq_theme'

export function readTheme(): ThemeMode {
  try {
    const t = localStorage.getItem(KEY)
    return t === 'light' || t === 'dark' ? t : 'auto'
  } catch { return 'auto' }
}

/** The class and theme-color are set by the script in admin.html, which also follows the phone. */
export function saveTheme(mode: ThemeMode) {
  try { mode === 'auto' ? localStorage.removeItem(KEY) : localStorage.setItem(KEY, mode) } catch { /* ignore */ }
  window.hqApplyTheme?.(mode)
}

declare global { interface Window { hqApplyTheme?: (mode?: string) => void } }
