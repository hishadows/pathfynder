export type TabKey = 'overview' | 'demand' | 'supply' | 'activity' | 'timeline'

export const TABS: { key: TabKey; label: string }[] = [
  { key: 'overview', label: 'Overview' },
  { key: 'demand', label: 'Demand' },
  { key: 'supply', label: 'Supply' },
  { key: 'activity', label: 'Activity' },
  { key: 'timeline', label: 'Timeline' },
]

const P = { fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round' } as const

function Icon({ k }: { k: TabKey }) {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" {...P}>
      {k === 'overview' && <><rect x="3" y="3" width="7" height="9" rx="1.5" /><rect x="14" y="3" width="7" height="5" rx="1.5" /><rect x="14" y="12" width="7" height="9" rx="1.5" /><rect x="3" y="16" width="7" height="5" rx="1.5" /></>}
      {k === 'demand' && <><path d="M3 17l6-6 4 4 8-8" /><path d="M15 7h6v6" /></>}
      {k === 'supply' && <><path d="M5 16l1.5-5.5A2 2 0 0 1 8.4 9h7.2a2 2 0 0 1 1.9 1.5L19 16" /><rect x="3" y="16" width="18" height="4" rx="1.5" /><circle cx="7.5" cy="18" r=".6" /><circle cx="16.5" cy="18" r=".6" /></>}
      {k === 'activity' && <path d="M3 12h4l3-8 4 16 3-8h4" />}
      {k === 'timeline' && <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>}
    </svg>
  )
}

/** Fixed bottom bar on phones. */
export function BottomTabs({ tab, onTab }: { tab: TabKey; onTab: (t: TabKey) => void }) {
  return (
    <nav className="md:hidden fixed bottom-0 inset-x-0 z-50 bg-surface border-t border-border grid grid-cols-5"
      style={{ paddingBottom: 'env(safe-area-inset-bottom)' }} aria-label="Sections">
      {TABS.map((t) => (
        <button key={t.key} onClick={() => onTab(t.key)} aria-current={tab === t.key ? 'page' : undefined}
          className={`flex flex-col items-center gap-0.5 pt-2 pb-1.5 text-[11px] font-medium ${tab === t.key ? 'text-accent' : 'text-txt-muted'}`}>
          <Icon k={t.key} />
          {t.label}
        </button>
      ))}
    </nav>
  )
}

/** Segmented control on md+. */
export function TopTabs({ tab, onTab }: { tab: TabKey; onTab: (t: TabKey) => void }) {
  return (
    <div className="hidden md:inline-flex self-start bg-surface2 border border-border rounded-full p-1 gap-1" role="tablist">
      {TABS.map((t) => (
        <button key={t.key} role="tab" aria-selected={tab === t.key} onClick={() => onTab(t.key)}
          className={`px-5 py-1.5 rounded-full text-[13px] font-medium transition-colors ${tab === t.key ? 'bg-surface text-txt shadow-sm border border-border' : 'text-txt-dim hover:text-txt border border-transparent'}`}>
          {t.label}
        </button>
      ))}
    </div>
  )
}
