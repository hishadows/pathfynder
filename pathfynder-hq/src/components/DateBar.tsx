import { dayCount, torontoToday, torontoDaysAgo } from '../lib/time'
import type { Range } from '../lib/range'
import { PLATFORMS, type Platform } from '../lib/platforms'

export const FIRST_DAY = '2026-06-05' // earliest message in the dataset

export const PRESETS: { key: string; label: string; make: () => Range }[] = [
  { key: 'today', label: 'Today', make: () => ({ start: torontoToday(), end: torontoToday(), label: 'Today' }) },
  { key: 'yesterday', label: 'Yesterday', make: () => ({ start: torontoDaysAgo(1), end: torontoDaysAgo(1), label: 'Yesterday' }) },
  { key: '7d', label: '7d', make: () => ({ start: torontoDaysAgo(6), end: torontoToday(), label: 'Last 7 days' }) },
  { key: '30d', label: '30d', make: () => ({ start: torontoDaysAgo(29), end: torontoToday(), label: 'Last 30 days' }) },
  { key: 'all', label: 'All', make: () => ({ start: FIRST_DAY, end: torontoToday(), label: 'All time' }) },
]

const chipOn = 'bg-accent border-accent text-white'
const chipOff = 'bg-surface border-border text-txt-dim hover:border-border2'
const input = 'bg-surface border border-border rounded-xl px-3 py-2 text-[13px] text-txt outline-none focus:border-accent min-w-0 w-full'

export default function DateBar({ range, activePreset, onPreset, onCustom, platforms, onPlatform, platformsOnly = false }: {
  range: Range
  activePreset: string
  onPreset: (key: string) => void
  onCustom: (start: string, end: string) => void
  platforms: Platform[]
  onPlatform: (key: Platform | null) => void
  platformsOnly?: boolean
}) {
  const today = torontoToday()
  const n = dayCount(range.start, range.end)
  const caption = n === 1 ? 'vs previous day' : `vs previous ${n} days`
  return (
    <div className="sticky top-12 z-40 bg-bg/95 backdrop-blur border-b border-border">
      <div className="max-w-[1400px] mx-auto px-4 md:px-6 py-2.5 flex flex-col gap-2.5">
        {!platformsOnly && <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
          {PRESETS.map((p) => (
            <button key={p.key} onClick={() => onPreset(p.key)} className={`chip ${activePreset === p.key ? chipOn : chipOff}`}>{p.label}</button>
          ))}
          <button onClick={() => onPreset('custom')} className={`chip ${activePreset === 'custom' ? chipOn : chipOff}`}>Custom</button>
          {activePreset !== 'all' && (
            <span className="hidden md:block ml-auto pl-2 text-[11px] text-txt-muted whitespace-nowrap">{caption}</span>
          )}
        </div>}
        {!platformsOnly && activePreset !== 'all' && <div className="md:hidden -mt-1 text-[11px] text-txt-muted">{caption}</div>}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar" role="group" aria-label="Platforms">
          <button onClick={() => onPlatform(null)} aria-pressed={!platforms.length} className={`chip !px-3 ${!platforms.length ? chipOn : chipOff}`}>All</button>
          {PLATFORMS.map((p) => {
            const on = platforms.includes(p.key)
            return (
              <button key={p.key} onClick={() => onPlatform(p.key)} aria-pressed={on}
                className={`chip !px-2.5 flex items-center gap-1.5 ${on ? 'text-txt' : 'bg-surface border-border text-txt-dim hover:border-border2'}`}
                style={on ? { borderColor: p.color, background: p.color.replace(')', ' / 0.14)') } : undefined}>
                <span className="inline-block w-2 h-2 rounded-full shrink-0" style={{ background: p.color }} />{p.label}
              </button>
            )
          })}
        </div>
        {!platformsOnly && activePreset === 'custom' && (
          <div className="grid grid-cols-2 gap-2 md:max-w-md">
            <label className="flex flex-col gap-1 text-[11px] text-txt-muted">From
              <input type="date" value={range.start} max={today} min={FIRST_DAY} onChange={(e) => e.target.value && onCustom(e.target.value, range.end)} className={input} />
            </label>
            <label className="flex flex-col gap-1 text-[11px] text-txt-muted">To
              <input type="date" value={range.end} max={today} min={range.start} onChange={(e) => e.target.value && onCustom(range.start, e.target.value)} className={input} />
            </label>
          </div>
        )}
      </div>
    </div>
  )
}
