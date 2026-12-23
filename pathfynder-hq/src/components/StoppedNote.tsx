import Icon from './Icon'
import { PLATFORMS, type Platform, type Summary } from '../lib/api'
import { daysBetween, fmtDay, todayStr } from '../lib/time'

/** Sources that posted earlier in the range and then nothing for the last two or more full days. */
function stopped(daily: Summary['daily'], start: string, end: string, chosen: Platform[]) {
  const byDay = new Map(daily.map((d) => [d.day, d]))
  const today = todayStr()
  const days = daysBetween(start, end).filter((d) => d <= today)
  return PLATFORMS.filter((p) => !chosen.length || chosen.includes(p.key)).flatMap((p) => {
    let last = -1
    days.forEach((day, i) => { if (byDay.get(day)?.[p.key]) last = i })
    const silent = days.slice(last + 1).filter((d) => d < today).length
    return last >= 0 && silent >= 2 ? [{ label: p.label, last: days[last] }] : []
  })
}

export default function StoppedNote({ daily, start, end, platforms }: {
  daily: Summary['daily']; start: string; end: string; platforms: Platform[]
}) {
  const list = stopped(daily, start, end, platforms)
  if (!list.length) return null
  return (
    <section className="card stopped-note" role="status">
      <Icon name="warn" />
      <div className="stack">
        {list.map((s) => <span key={s.label}>{s.label} stopped on {fmtDay(s.last)}. Totals after that day look lower.</span>)}
      </div>
    </section>
  )
}
