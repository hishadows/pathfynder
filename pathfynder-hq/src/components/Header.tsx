import { useEffect, useState } from 'react'
import { nowInToronto } from '../lib/time'
import { useTheme } from '../lib/theme'

export default function Header({ onRefresh, refreshing }: { onRefresh: () => void; refreshing: boolean }) {
  const { theme, toggle } = useTheme()
  const [clock, setClock] = useState(nowInToronto())
  useEffect(() => {
    const t = setInterval(() => setClock(nowInToronto()), 1000)
    return () => clearInterval(t)
  }, [])

  return (
    <header className="bg-surface border-b border-border h-14 px-4 sm:px-6 flex items-center gap-3 sticky top-0 z-50">
      <div className="w-9 h-9 bg-white rounded-lg flex items-center justify-center shrink-0 overflow-hidden">
        <img src="/logo.png" alt="Pathfynder" width={36} height={36} className="w-full h-full object-contain p-0.5" />
      </div>
      <div className="font-display text-[17px] font-bold">Path<span className="text-accent">fynder</span></div>
      <div className="hidden sm:block w-px h-5 bg-border" />
      <div className="hidden sm:block seclabel">Founder HQ</div>
      <div className="ml-auto flex items-center gap-3">
        <div className="flex items-center gap-1.5">
          <span className="w-1.5 h-1.5 rounded-full bg-green" style={{ boxShadow: '0 0 6px rgb(var(--c-green))' }} />
          <span className="hidden xs:inline font-display text-xs font-semibold text-txt-dim">{clock}</span>
        </div>
        <button onClick={toggle}
          aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} theme`}
          title={`Switch to ${theme === 'light' ? 'dark' : 'light'} theme`}
          className="flex items-center text-txt-muted bg-surface2 border border-border rounded-lg px-2.5 py-1.5 hover:border-accent hover:text-accent">
          {theme === 'light' ? (
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
            </svg>
          ) : (
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="4" />
              <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
            </svg>
          )}
        </button>
        <button onClick={onRefresh} disabled={refreshing}
          className="flex items-center gap-1.5 text-[11px] text-txt-muted bg-surface2 border border-border rounded-lg px-2.5 py-1.5 hover:border-accent hover:text-accent disabled:opacity-50">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2"
            strokeLinecap="round" strokeLinejoin="round" className={refreshing ? 'animate-spin' : ''}>
            <path d="M21 12a9 9 0 1 1-2.64-6.36M21 3v6h-6" />
          </svg>
          <span className="hidden xs:inline">{refreshing ? 'Syncing' : 'Refresh'}</span>
        </button>
      </div>
    </header>
  )
}
