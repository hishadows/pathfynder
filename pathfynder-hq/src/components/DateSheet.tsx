import { useState } from 'react'
import Sheet from './Sheet'
import Icon from './Icon'
import { Button, Chip } from './ui'
import { fetchCalendar } from '../lib/api'
import { PRESETS, resolveRange, useStore, type Overlay, type Range } from '../lib/store'
import { useData } from '../lib/useData'
import { addDays, dayCount, dowOf, FIRST_DAY, fmtDay, fmtDayLong, fmtMonth, todayStr, weekdayLong } from '../lib/time'

const monthStart = (day: string) => `${day.slice(0, 7)}-01`
const nextMonth = (first: string) => monthStart(addDays(first, 32))

export default function DateSheet({ overlay, showCompare }: { overlay: Overlay; showCompare: boolean }) {
  const { ranges, setRange, platforms, area, compare, setCompare, setOverlay } = useStore()
  const [draft, setDraft] = useState<Range>(ranges[overlay.scope])
  const [cmp, setCmp] = useState(compare)
  const [picking, setPicking] = useState<string | null>(null)
  const sel = resolveRange(draft)
  const [month, setMonth] = useState(() => monthStart(sel.end))
  const today = todayStr()
  const cal = useData(`cal:${month}:${platforms}:${area}`, () => fetchCalendar(month, nextMonth(month), platforms, area))
  const counts = new Map(cal.data?.map((d) => [d.day, d.n]))
  const max = Math.max(1, ...(cal.data?.map((d) => d.n) ?? []))
  const close = () => setOverlay(null)

  const pick = (day: string) => {
    if (picking && picking !== day) {
      const [start, end] = picking < day ? [picking, day] : [day, picking]
      setDraft({ preset: null, start, end })
      setPicking(null)
    } else {
      setDraft(day === today ? { preset: 'today' } : { preset: null, start: day, end: day })
      setPicking(day)
    }
  }

  const apply = () => {
    setRange(overlay.scope, draft)
    setCompare(cmp)
    close()
  }

  const single = sel.start === sel.end
  const days = Array.from({ length: dayCount(month, addDays(nextMonth(month), -1)) }, (_, i) => addDays(month, i))
  const showLabel = draft.preset && draft.preset !== 'today' && draft.preset !== 'yesterday'
    ? sel.label.toLowerCase()
    : single ? fmtDayLong(sel.start) : `${fmtDay(sel.start)} to ${fmtDay(sel.end)}`

  return (
    <Sheet title="Date" onClose={close} anchor={overlay.anchor} width={390}>
      <div className="chips">
        {PRESETS.map((p) => (
          <Chip key={p.key} on={draft.preset === p.key} onClick={() => { setDraft({ preset: p.key }); setPicking(null); setMonth(monthStart(resolveRange({ preset: p.key }).end)) }}>{p.chip}</Chip>
        ))}
      </div>
      <div className="month-nav">
        <button type="button" className="icon-btn" aria-label="Previous month" disabled={month <= monthStart(FIRST_DAY)}
          onClick={() => setMonth(monthStart(addDays(month, -1)))}><Icon name="left" size={22} /></button>
        <span>{fmtMonth(month)}</span>
        <button type="button" className="icon-btn" aria-label="Next month" disabled={month >= monthStart(today)}
          onClick={() => setMonth(nextMonth(month))}><Icon name="right" size={22} /></button>
      </div>
      <div className="calendar">
        {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => <span key={d}>{d}</span>)}
        {Array.from({ length: dowOf(month) }, (_, i) => <span key={i} />)}
        {days.map((day) => {
          const off = day > today || day < FIRST_DAY
          const edge = !off && (day === sel.start || day === sel.end)
          const inside = !off && day > sel.start && day < sel.end && draft.preset !== 'all'
          const n = counts.get(day) ?? 0
          return (
            <button key={day} type="button" disabled={off} aria-pressed={edge || inside}
              aria-label={`${fmtDayLong(day)}${n ? `, ${n} requests` : ''}`}
              className={edge && draft.preset !== 'all' ? 'edge' : inside ? 'inside' : ''}
              style={{ ['--t' as string]: off ? 0 : n / max }} onClick={() => pick(day)}>
              {Number(day.slice(8))}
            </button>
          )
        })}
      </div>
      <span className="note left">Darker days had more requests. Tap two days for a range.</span>
      {showCompare && (
        <div className="group">
          <span className="group-title">Compare with</span>
          <div className="chips">
            <Chip on={cmp === 'usual'} onClick={() => setCmp('usual')}>Usual {weekdayLong(sel.end)}</Chip>
            <Chip on={cmp === 'yesterday'} onClick={() => setCmp('yesterday')}>Yesterday</Chip>
            <Chip on={cmp === 'last'} onClick={() => setCmp('last')}>Last {weekdayLong(sel.end)}</Chip>
          </div>
        </div>
      )}
      <Button onClick={apply}>Show {showLabel}</Button>
    </Sheet>
  )
}
