import { useWidth } from '../lib/hooks'
import { place, textBox, type Box, type Spot } from '../lib/labels'
import { num } from '../lib/format'
import { addDays, fmtDay } from '../lib/time'

const path = (pts: [number, number][]) => pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join('')

/** The day as a road: requests so far (solid), the comparison day (dashed), the estimate to midnight (dotted). */
export function DayCurve({ hours, compare, hoursDone, total, projected, compareTotal, compareLabel, tall, label }: {
  hours: number[]; compare: number[]; hoursDone: number; total: number; projected: number | null
  compareTotal: number; compareLabel: string; tall: boolean; label: string
}) {
  const [ref, W] = useWidth<HTMLDivElement>(358)
  const H = tall ? 230 : 190
  const base = H - 24, top = 26
  const cum = (list: number[]) => list.reduce((acc, v) => [...acc, acc[acc.length - 1] + v], [0])
  const usual = cum(compare)
  const max = Math.max(projected ?? 0, usual[24] ?? 0, compareTotal, total, 1)
  const x = (t: number) => 2 + ((W - 10) * t) / 24
  const y = (v: number) => base - (v * (base - top)) / max
  const sums = cum(hours)
  const full = Math.floor(hoursDone)
  const line: [number, number][] = sums.slice(0, full + 1).map((v, i) => [x(i), y(v)])
  if (hoursDone > full) line.push([x(hoursDone), y(total)])
  const [nx, ny] = [x(hoursDone), y(total)]
  // Put each label in the first free spot: never on a line, the marker or another label.
  const lines: [number, number][][] = [line, usual.map((v, i) => [x(i), y(v)])]
  if (projected !== null) lines.push([[nx, ny], [x(24), y(projected)]])
  const topText = projected === null ? '' : `about ${num(projected)} by midnight`
  const taken: Box[] = [{ x0: nx - 14, x1: nx + 14, y0: ny - 14, y1: ny + 14 }]
  if (topText) taken.push(textBox(W, 14, topText, 13, 'end'))
  const limits = { width: W, bottom: base - 2 }

  const nowSize = tall ? 18 : 16
  const nowText = `${num(total)}${projected !== null ? ' now' : ''}`
  const nowSpots: Spot[] = [-16, -28, -42, 30, 44, -58, -74, 60].flatMap((dy): Spot[] => [
    { x: nx - 14, y: ny + dy, anchor: 'end' }, { x: nx + 14, y: ny + dy, anchor: 'start' },
  ])
  const nowAt = place(nowSpots, nowText, nowSize, lines, taken, limits)
  taken.push(textBox(nowAt.x, nowAt.y, nowText, nowSize, nowAt.anchor))

  const usualText = `${compareLabel} ${num(compareTotal)}`
  const end = y(compareTotal)
  const heights = Array.from({ length: Math.ceil((base - 16) / 3) }, (_, i) => 14 + i * 3)
    .sort((p, q) => Math.abs(p - end - 18) - Math.abs(q - end - 18))
  const usualSpots: Spot[] = [W, W - 70, W - 140].flatMap((px) => heights.map((py): Spot => ({ x: px, y: py, anchor: 'end' })))
  const usualAt = place(usualSpots, usualText, 13, lines, taken, limits)
  return (
    <div ref={ref} className="curve">
      <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} role="img" aria-label={label}>
        <line x1="0" x2={W} y1={base + 0.5} y2={base + 0.5} stroke="var(--track)" />
        <path d={`${path(line)}L${nx.toFixed(1)} ${base}L2 ${base}Z`} fill="var(--track)" />
        <path d={path(usual.map((v, i) => [x(i), y(v)]))} fill="none" stroke="var(--hero-dim)" strokeWidth="2" strokeDasharray="7 7" opacity=".85" />
        {projected !== null && <path d={path([[nx, ny], [x(24), y(projected)]])} fill="none" stroke="var(--hero-line)" strokeWidth="3" strokeDasharray="1 8" strokeLinecap="round" />}
        <path className="draw" pathLength={1} d={path(line)} fill="none" stroke="var(--hero-line)" strokeWidth="4" strokeLinejoin="round" strokeLinecap="round" />
        <circle cx={nx} cy={ny} r="8" fill="var(--hero)" stroke="var(--hero-line)" strokeWidth="4" />
        <text x={nowAt.x} y={nowAt.y} textAnchor={nowAt.anchor} fill="var(--hero-txt)" fontSize={nowSize} fontWeight="600">{nowText}</text>
        {topText && <text x={W} y={14} textAnchor="end" fill="var(--hero-txt)" fontSize="13">{topText}</text>}
        {compareTotal > 0 && <text x={usualAt.x} y={usualAt.y} textAnchor={usualAt.anchor} fill="var(--hero-dim)" fontSize="13">{usualText}</text>}
        {[[0, '12 AM'], [6, '6 AM'], [12, '12 PM'], [18, '6 PM']].map(([h, t]) => (
          <text key={t} x={x(h as number)} y={H - 4} fill="var(--hero-dim)" fontSize="13" textAnchor={h ? 'middle' : 'start'}>{t}</text>
        ))}
      </svg>
    </div>
  )
}

/** Two lines of daily totals on the green header, for ranges longer than a day. */
export function RangeCurve({ now, before, tall, label }: { now: number[]; before: number[]; tall: boolean; label: string }) {
  const [ref, W] = useWidth<HTMLDivElement>(358)
  const H = tall ? 230 : 190
  const max = Math.max(...now, ...before, 1)
  const pts = (list: number[]): [number, number][] =>
    list.map((v, i) => [2 + ((W - 6) * i) / Math.max(list.length - 1, 1), H - 24 - (v * (H - 46)) / max])
  return (
    <div ref={ref} className="curve">
      <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} role="img" aria-label={label}>
        <line x1="0" x2={W} y1={H - 23.5} y2={H - 23.5} stroke="var(--track)" />
        {before.length > 0 && <path d={path(pts(before))} fill="none" stroke="var(--hero-dim)" strokeWidth="2" strokeDasharray="7 7" />}
        <path className="draw" pathLength={1} d={path(pts(now))} fill="none" stroke="var(--hero-line)" strokeWidth="3" strokeLinejoin="round" />
        <text x={W} y={14} textAnchor="end" fill="var(--hero-txt)" fontSize="13">{num(Math.round(now.reduce((a, b) => a + b, 0) / Math.max(now.length, 1)))} a day</text>
      </svg>
    </div>
  )
}

export function DailyChart({ start, now, before, label }: { start: string; now: number[]; before: number[]; label: string }) {
  const [ref, W] = useWidth<HTMLDivElement>(338)
  const max = Math.max(...now, ...before, 1)
  const step = [1, 2, 3, 5, 10, 15, 25, 50, 100, 200, 300, 500, 1000, 2000, 5000].find((s) => s * 2.5 >= max) ?? 10000
  const x = (i: number) => (now.length > 1 ? 2 + ((W - 4) * i) / (now.length - 1) : W / 2)
  const y = (v: number) => 166 - (v * 126) / max
  const pts = (list: number[]) => list.map((v, i) => [x(i), y(v)] as [number, number])
  const peak = now.indexOf(Math.max(...now))
  const ticks = now.length > 2 ? [0, Math.round((now.length - 1) / 2), now.length - 1] : now.map((_, i) => i)
  return (
    <div ref={ref}>
      <svg viewBox={`0 0 ${W} 190`} width={W} height={190} role="img" aria-label={label}>
        {[step, step * 2].filter((v) => v <= max).map((v) => (
          <g key={v}>
            <line x1="0" x2={W} y1={y(v)} y2={y(v)} stroke="var(--line)" />
            <text x="0" y={y(v) - 5} fontSize="13" fill="var(--dim)">{num(v)}</text>
          </g>
        ))}
        <line x1="0" x2={W} y1="166" y2="166" stroke="var(--line2)" />
        {before.length > 1 && <path d={path(pts(before))} fill="none" stroke="var(--muted-line)" strokeWidth="2" strokeDasharray="5 5" />}
        <path d={path(pts(now))} fill="none" stroke="var(--link)" strokeWidth="2.5" strokeLinejoin="round" />
        {now.length > 0 && now[peak] > 0 && (
          <g>
            <circle cx={x(peak)} cy={y(now[peak])} r="5" fill="var(--link)" stroke="var(--card)" strokeWidth="2" />
            <text x={Math.max(48, Math.min(W - 48, x(peak)))} y={y(now[peak]) - 10} fontSize="13" fontWeight="600" textAnchor="middle" fill="var(--txt)">
              {fmtDay(addDays(start, peak))}, {num(now[peak])}
            </text>
          </g>
        )}
        {ticks.map((i, n) => (
          <text key={i} x={x(i)} y="184" fontSize="13" fill="var(--dim)" textAnchor={ticks.length === 1 ? 'middle' : n === 0 ? 'start' : n === ticks.length - 1 ? 'end' : 'middle'}>
            {fmtDay(addDays(start, i))}
          </text>
        ))}
      </svg>
    </div>
  )
}

export function RatioChart({ values }: { values: (number | null)[] }) {
  const [ref, W] = useWidth<HTMLDivElement>(340)
  const real = values.filter((v): v is number => v !== null)
  const max = Math.max(4, ...real)
  const y = (v: number) => 85 - (v * 80) / max
  const pts = values.flatMap((v, i) =>
    v === null ? [] : [[values.length > 1 ? 2 + ((W - 4) * i) / (values.length - 1) : W / 2, y(v)] as [number, number]])
  return (
    <div ref={ref}>
      <svg viewBox={`0 0 ${W} 90`} width={W} height={90} role="img"
        aria-label={`Riders per driver by day, between ${real.length ? Math.min(...real).toFixed(1) : 0} and ${real.length ? Math.max(...real).toFixed(1) : 0}`}>
        <line x1="0" x2={W} y1={y(3)} y2={y(3)} stroke="var(--short)" strokeDasharray="4 4" />
        {pts.length === 1
          ? <circle cx={pts[0][0]} cy={pts[0][1]} r="4" fill="var(--link)" />
          : <path d={path(pts)} fill="none" stroke="var(--link)" strokeWidth="2.5" />}
      </svg>
    </div>
  )
}

/** Riders and drivers side by side (14 days, weekdays, hours). */
export function PairBars({ items, height = 110, ticks, label }: {
  items: { riders: number; drivers: number; title: string }[]; height?: number; ticks: string[]; label: string
}) {
  const max = Math.max(...items.map((i) => Math.max(i.riders, i.drivers)), 1)
  return (
    <div role="img" aria-label={label}>
      <div className="pair-bars" style={{ height }}>
        {items.map((it, i) => (
          <div key={i} title={it.title}>
            <span style={{ height: `${(it.riders / max) * 100}%`, background: 'var(--rider)' }} />
            <span style={{ height: `${(it.drivers / max) * 100}%`, background: 'var(--driver)' }} />
          </div>
        ))}
      </div>
      <div className="ticks">{ticks.map((t, i) => <span key={i}>{t}</span>)}</div>
    </div>
  )
}

export function HBars({ items, color }: { items: { name: string; n: number }[]; color: 'rider' | 'link' }) {
  const max = Math.max(...items.map((i) => i.n), 1)
  if (!items.length) return <span className="quiet">Nothing in this range.</span>
  return (
    <div className="hbars">
      {items.map((i) => (
        <div key={i.name}>
          <span><span>{i.name}</span><b>{num(i.n)}</b></span>
          <i style={{ width: `${(i.n / max) * 100}%`, background: `var(--${color})` }} />
        </div>
      ))}
    </div>
  )
}

const PARTS = [['Night', '12–6 AM'], ['Morning', '6–11 AM'], ['Midday', '11 AM–3 PM'], ['Afternoon', '2–6 PM'], ['Evening', '6 PM–12']]
const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
const cellText = (v: number) => (v > 0 && v < 1 ? v.toFixed(1) : String(Math.round(v)))

export function Heat({ heat }: { heat: number[][] }) {
  let best = { v: 0, d: 0, p: 0 }
  heat.forEach((row, d) => row.forEach((v, p) => { if (v > best.v) best = { v, d, p } }))
  const summary = best.v > 0
    ? `${DAYS[best.d]} ${PARTS[best.p][0].toLowerCase()} is the busiest: ${cellText(best.v)} ${best.v === 1 ? 'request' : 'requests'} on average.`
    : 'No rider posts on this route in the last 30 days.'
  return (
    <>
      <div className="heat" role="img" aria-label={summary}>
        <span />
        {DAYS.map((d) => <span key={d} className="heat-head">{d.slice(0, 3)}</span>)}
        {PARTS.map(([name, hours], p) => (
          <div key={name} className="contents">
            <span className="heat-row" title={hours}>{name}</span>
            {DAYS.map((day, d) => {
              const v = heat[d]?.[p] ?? 0
              const t = best.v ? v / best.v : 0
              return <span key={day} className={`heat-cell ${t > 0.75 ? 'hot' : ''}`} style={{ ['--t' as string]: t }}>{cellText(v)}</span>
            })}
          </div>
        ))}
      </div>
      <span className="note left">{summary}</span>
    </>
  )
}
