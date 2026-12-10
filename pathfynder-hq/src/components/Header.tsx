import { useTheme } from '../lib/theme'

const btn = 'w-9 h-9 flex items-center justify-center rounded-full text-txt-dim hover:text-accent hover:bg-surface2 disabled:opacity-50'

export default function Header({ onRefresh, refreshing }: { onRefresh: () => void; refreshing: boolean }) {
  const { theme, toggle } = useTheme()
  const next = theme === 'light' ? 'dark' : 'light'
  return (
    <header className="bg-surface border-b border-border h-12 px-4 md:px-6 flex items-center gap-2.5 sticky top-0 z-50">
      <div className="w-7 h-7 bg-white rounded-lg border border-border flex items-center justify-center shrink-0 overflow-hidden">
        <img src="/logo.png" alt="Pathfynder" width={28} height={28} className="w-full h-full object-contain p-0.5" />
      </div>
      <div className="text-[15px] font-semibold tracking-tight">Founder HQ</div>
      <div className="ml-auto flex items-center gap-1">
        <button onClick={toggle} aria-label={`Switch to ${next} theme`} title={`Switch to ${next} theme`} className={btn}>
          {theme === 'light' ? (
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
            </svg>
          ) : (
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="4" />
              <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
            </svg>
          )}
        </button>
        <button onClick={onRefresh} disabled={refreshing} aria-label="Refresh" title="Refresh" className={btn}>
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
            strokeLinecap="round" strokeLinejoin="round" className={refreshing ? 'animate-spin' : ''}>
            <path d="M21 12a9 9 0 1 1-2.64-6.36M21 3v6h-6" />
          </svg>
        </button>
      </div>
    </header>
  )
}
