import { useEffect, useMemo, useRef, useState } from 'react'
import { formatInTimeZone } from 'date-fns-tz'
import { Card, Delta, n0 } from '../components/ui'
import LoadError from '../components/LoadError'
import { FIRST_DAY } from '../components/DateBar'
import { fetchTimeline, type TimelineRow } from '../lib/api'
import { platformMeta, type Platform } from '../lib/platforms'
import { TZ, addDays, fmtClock, torontoToday } from '../lib/time'

const chipOn = 'bg-accent border-accent text-white'
const chipOff = 'bg-surface border-border text-txt-dim hover:border-border2'
const PAGE = 200

type Role = 'passenger' | 'driver' | 'other'
interface Row extends TimelineRow { key: string; role: Role; sod: number; hour: number }

const hms = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hourCycle: 'h23', hour: '2-digit', minute: '2-digit', second: '2-digit' })
/** Seconds since Toronto midnight for an instant. */
function secOfDay(d: Date): number {
  const [h, m, s] = hms.format(d).split(':').map(Number)
  return h * 3600 + m * 60 + s
}
function prep(rows: TimelineRow[]): Row[] {
  return rows.map((r) => {
    const t = (r.type ?? '').toLowerCase()
    const sod = secOfDay(new Date(r.msg_ts))
    return { ...r, key: `${r.platform}-${r.id}`, role: t === 'driver' ? 'driver' : t === 'passenger' ? 'passenger' : 'other', sod, hour: Math.floor(sod / 3600) }
  })
}

const lbl = (s: string | null) => {
  const x = (s ?? '').replace(/, Ontario, Canada/g, '').replace(/, ON, Canada/g, '').replace(/, Canada/g, '')
  return x.split(',')[0].trim() || '—'
}

function fmtGap(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000))
  if (s < 60) return `+${s}s`
  const m = Math.floor(s / 60)
  if (m < 60) return `+${m}m ${String(s % 60).padStart(2, '0')}s`
  return `+${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m`
}

/** Fetch one day; silent background refresh (no skeleton) when `live`. */
function useDay(day: string, platforms: Platform[], nonce: number, live: boolean, tick: number) {
  const [st, setSt] = useState<{ rows: Row[] | null; loading: boolean; error: boolean }>({ rows: null, loading: true, error: false })
  const [tries, setTries] = useState(0)
  const pf = platforms.join(',')
  const seenKey = useRef('')
  useEffect(() => {
    let alive = true
    const k = `${day}|${pf}|${nonce}|${tries}`
    const fresh = seenKey.current !== k
    if (fresh) { seenKey.current = k; setSt({ rows: null, loading: true, error: false }) }
    fetchTimeline(day, platforms)
      .then((r) => { if (alive) setSt({ rows: prep(r), loading: false, error: false }) })
      .catch(() => { if (alive && fresh) setSt({ rows: null, loading: false, error: true }) })
    return () => { alive = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [day, pf, nonce, tries, live ? tick : 0])
  return { ...st, reload: () => setTries((t) => t + 1) }
}

function Clock() {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const i = setInterval(() => setNow(new Date()), 1000)
    return () => clearInterval(i)
  }, [])
  return (
    <div className="card p-4 flex items-center justify-between gap-3">
      <div>
        <div className="text-[11px] font-medium text-txt-muted">Toronto time</div>
        <div className="text-[13px] text-txt-dim mt-0.5">{formatInTimeZone(now, TZ, 'EEE, MMM d')}</div>
      </div>
      <div className="num text-[34px] whitespace-nowrap">{formatInTimeZone(now, TZ, 'h:mm:ss a')}</div>
    </div>
  )
}

function DayPicker({ day, onDay }: { day: string; onDay: (d: string) => void }) {
  const today = torontoToday()
  const yest = addDays(today, -1)
  const arrow = 'w-9 h-9 rounded-full border border-border bg-surface text-txt-dim text-[16px] flex items-center justify-center disabled:opacity-35 shrink-0'
  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
        <button onClick={() => onDay(today)} className={`chip ${day === today ? chipOn : chipOff}`}>Today</button>
        <button onClick={() => onDay(yest)} className={`chip ${day === yest ? chipOn : chipOff}`}>Yesterday</button>
      </div>
      <div className="flex items-center gap-2">
        <button aria-label="Previous day" disabled={day <= FIRST_DAY} onClick={() => onDay(addDays(day, -1))} className={arrow}>‹</button>
        <input type="date" value={day} min={FIRST_DAY} max={today} onChange={(e) => e.target.value && onDay(e.target.value)}
          className="bg-surface border border-border rounded-xl px-3 py-2 text-[13px] text-txt outline-none focus:border-accent min-w-0 flex-1" />
        <button aria-label="Next day" disabled={day >= today} onClick={() => onDay(addDays(day, 1))} className={arrow}>›</button>
      </div>
    </div>
  )
}

function counts(rows: Row[]) {
  let p = 0, d = 0
  for (const r of rows) { if (r.role === 'passenger') p++; else if (r.role === 'driver') d++ }
  return { passengers: p, drivers: d, total: rows.length }
}

function Compare({ cur, prev, isToday, nowSod, day }: { cur: Row[]; prev: Row[]; isToday: boolean; nowSod: number; day: string }) {
  const prevCmp = isToday ? prev.filter((r) => r.sod <= nowSod) : prev
  const c = counts(cur), p = counts(prevCmp), full = counts(prev)
  const items = [
    { label: 'Passengers', c: c.passengers, p: p.passengers, dot: 'bg-accent' },
    { label: 'Drivers', c: c.drivers, p: p.drivers, dot: 'bg-purple' },
    { label: 'Total', c: c.total, p: p.total, dot: 'bg-txt-muted' },
  ]
  return (
    <Card title="vs previous day" right={isToday ? 'by this time yesterday' : `${day} vs ${addDays(day, -1)}`}>
      <div className="grid grid-cols-3 gap-2">
        {items.map((i) => (
          <div key={i.label} className="min-w-0">
            <div className="text-[11px] text-txt-muted flex items-center gap-1.5"><span className={`w-2 h-2 rounded-full ${i.dot}`} />{i.label}</div>
            <div className="num text-[26px] mt-2">{n0(i.c)}</div>
            <div className="mt-1.5 text-[11px] text-txt-muted whitespace-nowrap">{n0(i.p)} prev</div>
            <div className="h-4 mt-0.5">
              {i.p === 0 && i.c > 0 ? <span className="text-[11px] font-semibold text-green">▲ new</span> : <Delta cur={i.c} prev={i.p} />}
            </div>
          </div>
        ))}
      </div>
      {isToday && <div className="mt-3 pt-3 border-t border-border text-[11px] text-txt-muted">Yesterday full day: {n0(full.total)} total ({n0(full.passengers)} passengers, {n0(full.drivers)} drivers)</div>}
    </Card>
  )
}

const hr12 = (h: number) => `${h % 12 || 12} ${h % 24 < 12 ? 'AM' : 'PM'}`
const hrRange = (h: number) => `${hr12(h)} – ${hr12(h + 1)}`
const hrTick = (h: number) => (h % 6 === 0 ? `${h % 12 || 12}${h < 12 ? 'a' : 'p'}` : String(h % 12 || 12))

function HourChart({ cur, prev, isToday, nowHour, nowSod }: { cur: Row[]; prev: Row[]; isToday: boolean; nowHour: number; nowSod: number }) {
  const { a, b, pa, dr, max } = useMemo(() => {
    const a: number[] = Array(24).fill(0), b: number[] = Array(24).fill(0), pa: number[] = Array(24).fill(0), dr: number[] = Array(24).fill(0)
    cur.forEach((r) => { a[r.hour]++; if (r.role === 'passenger') pa[r.hour]++; else if (r.role === 'driver') dr[r.hour]++ })
    prev.forEach((r) => b[r.hour]++)
    return { a, b, pa, dr, max: Math.max(1, ...a, ...b) }
  }, [cur, prev])
  const [hover, setHover] = useState<number | null>(null)
  const [sel, setSel] = useState<number | null>(null)
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const off = (e: PointerEvent) => { if (box.current && !box.current.contains(e.target as Node)) setSel(null) }
    document.addEventListener('pointerdown', off)
    return () => document.removeEventListener('pointerdown', off)
  }, [])
  const active = hover ?? sel
  const future = (h: number) => isToday && h > nowHour
  const curWord = isToday ? 'today' : 'selected day', prevWord = isToday ? 'yesterday' : 'previous day'

  const peak = (arr: number[], upTo = 23) => {
    let best = -1
    for (let h = 0; h <= upTo; h++) if (arr[h] > 0 && (best < 0 || arr[h] > arr[best])) best = h
    return best
  }
  const bc = peak(a, isToday ? nowHour : 23), bp = peak(b)
  const bpp = peak(pa, isToday ? nowHour : 23)
  const passed = isToday ? nowHour : 24
  let qh = -1, zeros = 0
  for (let h = 0; h < passed; h++) { if (a[h] === 0) zeros++; else if (qh < 0 || a[h] < a[qh]) qh = h }
  const sameSoFar = prev.filter((r) => r.hour === nowHour && r.sod <= nowSod).length

  const tile = (label: string, value: string, sub?: React.ReactNode) => (
    <div className="rounded-xl bg-surface2 px-3 py-2.5 min-w-0">
      <div className="text-[11px] text-txt-muted truncate">{label}</div>
      <div className="num text-[17px] mt-1 whitespace-nowrap">{value}</div>
      <div className="text-[11px] text-txt-muted mt-0.5 min-h-[16px]">{sub}</div>
    </div>
  )

  let info: React.ReactNode = 'Tap or hover an hour for details'
  if (active != null) {
    const h = active
    info = (
      <span className="block">
        <b className="text-txt font-semibold">{hrRange(h)}</b>
        {' · '}{future(h) ? `not yet ${curWord}` : <><b className="text-txt font-semibold">{n0(a[h])}</b> {curWord} ({n0(pa[h])} passengers, {n0(dr[h])} drivers)</>}
        {' · '}<b className="text-txt font-semibold">{n0(b[h])}</b> {prevWord}
        {!future(h) && (b[h] === 0 && a[h] > 0 ? <span className="text-green font-semibold"> ▲ new</span> : <> <Delta cur={a[h]} prev={b[h]} /></>)}
      </span>
    )
  }

  return (
    <Card title="By hour" right={
      <span className="flex items-center gap-2.5">
        <span className="flex items-center gap-1"><i className="w-2 h-2 rounded-sm bg-accent inline-block" />Pass.</span>
        <span className="flex items-center gap-1"><i className="w-2 h-2 rounded-sm bg-purple inline-block" />Driver</span>
        <span className="flex items-center gap-1"><i className="w-2 h-2 rounded-sm bg-txt-muted/30 inline-block" />Prev</span>
      </span>
    }>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-2 mb-4">
        {tile(isToday ? 'Busiest hour so far' : 'Busiest hour', bc < 0 ? '—' : hrRange(bc), bc < 0 ? undefined : `${n0(a[bc])} request${a[bc] === 1 ? '' : 's'}`)}
        {tile(isToday ? 'Busiest yesterday' : 'Busiest prev. day', bp < 0 ? '—' : hrRange(bp), bp < 0 ? undefined : `${n0(b[bp])} request${b[bp] === 1 ? '' : 's'}`)}
        {isToday
          ? tile('This hour vs yesterday', `${n0(a[nowHour])} vs ${n0(sameSoFar)}`, (
            <span className="block leading-4">
              {sameSoFar === 0 && a[nowHour] > 0 ? <span className="text-green font-semibold">▲ new</span> : <Delta cur={a[nowHour]} prev={sameSoFar} />}
              <span className="block">full hour yday: {n0(b[nowHour])}</span>
            </span>
          ))
          : tile('Busiest passenger hour', bpp < 0 ? '—' : hrRange(bpp), bpp < 0 ? undefined : `${n0(pa[bpp])} passengers`)}
        {tile('Quietest hour', qh < 0 ? '—' : hrRange(qh), qh < 0 ? undefined : `${n0(a[qh])} request${a[qh] === 1 ? '' : 's'}${zeros ? ` · ${zeros}h empty` : ''}`)}
      </div>
      <div ref={box}>
        <div className="text-[10px] text-txt-muted mb-1">peak {n0(max)}/h</div>
        <div className="flex gap-[2px] h-[130px] border-b border-border" role="group" aria-label="Requests per hour, selected day vs previous day">
          {a.map((v, h) => {
            const isNow = isToday && h === nowHour
            return (
              <button
                key={h}
                type="button"
                aria-pressed={sel === h}
                aria-label={`${hrRange(h)}: ${future(h) ? 'not yet' : `${v} ${curWord} (${pa[h]} passengers, ${dr[h]} drivers)`}, ${b[h]} ${prevWord}`}
                onPointerEnter={(e) => { if (e.pointerType === 'mouse') setHover(h) }}
                onPointerLeave={(e) => { if (e.pointerType === 'mouse') setHover(null) }}
                onClick={() => setSel((s) => (s === h ? null : h))}
                className={`relative flex-1 min-w-0 h-full rounded-sm outline-none focus-visible:ring-1 focus-visible:ring-accent transition-opacity ${active != null && active !== h ? 'opacity-40' : ''} ${isNow ? 'border border-dotted border-txt-muted' : ''} ${active === h ? 'bg-surface2' : ''}`}
              >
                <span className="absolute inset-x-0 bottom-0 rounded-t-sm bg-txt-muted/30" style={{ height: `${(b[h] / max) * 100}%` }} />
                {!future(h) && (
                  <span className="absolute inset-x-[15%] bottom-0 flex flex-col-reverse rounded-t-sm overflow-hidden" style={{ height: `${(v / max) * 100}%` }}>
                    <span className="bg-accent" style={{ flexGrow: pa[h] }} />
                    <span className="bg-purple" style={{ flexGrow: dr[h] }} />
                    <span className="bg-txt-dim" style={{ flexGrow: v - pa[h] - dr[h] }} />
                  </span>
                )}
              </button>
            )
          })}
        </div>
        <div className="flex gap-[2px] mt-1.5" aria-hidden="true">
          {a.map((_, h) => (
            <div key={h} className={`flex-1 min-w-0 text-center text-[9px] leading-3 whitespace-nowrap ${active === h ? 'text-txt font-semibold' : 'text-txt-muted'}`}>{hrTick(h)}</div>
          ))}
        </div>
        <div className="mt-3 rounded-xl bg-surface2 px-3 py-2 text-[12px] text-txt-muted min-h-[40px] flex items-center" aria-live="polite">{info}</div>
        {isToday && <div className="text-[10px] text-txt-muted mt-2">Dotted outline = current hour</div>}
      </div>
    </Card>
  )
}

type Filter = 'all' | 'passenger' | 'driver'

function List({ rows, fresh }: { rows: Row[]; fresh: Set<string> }) {
  const [filter, setFilter] = useState<Filter>('all')
  const [shown, setShown] = useState(PAGE)
  useEffect(() => { setShown(PAGE) }, [filter, rows[0]?.key])
  const n = counts(rows)
  const list = useMemo(() => (filter === 'all' ? rows : rows.filter((r) => r.role === filter)), [rows, filter])
  const chips: { k: Filter; label: string; n: number }[] = [
    { k: 'all', label: 'All', n: n.total }, { k: 'passenger', label: 'Passenger', n: n.passengers }, { k: 'driver', label: 'Driver', n: n.drivers },
  ]
  return (
    <section>
      <div className="flex items-center gap-2 mb-3 overflow-x-auto no-scrollbar">
        {chips.map((c) => (
          <button key={c.k} onClick={() => setFilter(c.k)} aria-pressed={filter === c.k} className={`chip ${filter === c.k ? chipOn : chipOff}`}>{c.label} {n0(c.n)}</button>
        ))}
      </div>
      {!list.length && <div className="card p-4 text-[13px] text-txt-muted text-center">No requests</div>}
      <div className="flex flex-col gap-2">
        {list.slice(0, shown).map((r, i) => {
          const older = list[i + 1]
          const pm = platformMeta(r.platform)
          const pop = r.platform === 'poparide'
          return (
            <div key={r.key} className={`card px-3.5 py-3 transition-colors duration-1000 ${fresh.has(r.key) ? '!bg-accent/15 !border-accent' : ''}`}>
              <div className="flex items-center gap-2 text-[12px]">
                <span className="w-2 h-2 rounded-full shrink-0" style={{ background: pm?.color }} title={pm?.label} />
                <span className="num text-[13px]">{fmtClock(r.msg_ts)}</span>
                {pop && <span className="text-txt-muted">seen</span>}
                <span className={`pill ${r.role === 'driver' ? 'bg-purple/15 text-purple' : r.role === 'passenger' ? 'bg-accent/15 text-accent' : 'bg-surface2 text-txt-dim'}`}>
                  {r.role === 'driver' ? 'Driver' : r.role === 'passenger' ? 'Passenger' : '?'}
                </span>
                {older && <span className="ml-auto text-[11px] text-txt-muted num !font-medium whitespace-nowrap">{fmtGap(new Date(r.msg_ts).getTime() - new Date(older.msg_ts).getTime())}</span>}
              </div>
              <div className="text-[13px] text-txt mt-1.5 break-words">{lbl(r.pickup_label)} → {lbl(r.dropoff_label)}</div>
              <div className="text-[11px] text-txt-muted mt-0.5 truncate">
                {r.sender_name || 'Unknown'}{r.group_name ? ` · ${r.group_name}` : ''}
              </div>
            </div>
          )
        })}
      </div>
      {list.length > shown && (
        <button onClick={() => setShown((s) => s + PAGE)} className="chip w-full mt-3 bg-surface border-border text-txt-dim text-center">
          Show more ({n0(list.length - shown)} left)
        </button>
      )}
    </section>
  )
}

export default function Timeline({ platforms, nonce }: { platforms: Platform[]; nonce: number }) {
  const [day, setDay] = useState(torontoToday)
  const today = torontoToday()
  const isToday = day === today
  const [tick, setTick] = useState(0)
  const [, setClock] = useState(0)
  useEffect(() => {
    const i = setInterval(() => setClock((c) => c + 1), 1000) // keeps "by this time yesterday" moving
    return () => clearInterval(i)
  }, [])
  useEffect(() => {
    if (!isToday) return
    const i = setInterval(() => setTick((t) => t + 1), 15000)
    return () => clearInterval(i)
  }, [isToday])

  const cur = useDay(day, platforms, nonce, isToday, tick)
  const prev = useDay(addDays(day, -1), platforms, nonce, false, 0)

  // highlight rows that were not in the previous fetch
  const known = useRef<{ day: string; keys: Set<string> } | null>(null)
  const [fresh, setFresh] = useState<Set<string>>(new Set())
  useEffect(() => {
    if (!cur.rows) return
    const keys = new Set(cur.rows.map((r) => r.key))
    const k = known.current
    if (k && k.day === day) {
      const added = new Set([...keys].filter((x) => !k.keys.has(x)))
      if (added.size) { setFresh(added); setTimeout(() => setFresh(new Set()), 4000) }
    }
    known.current = { day, keys }
  }, [cur.rows, day])

  const now = new Date()
  const nowSod = secOfDay(now)
  const err = cur.error || prev.error
  const ready = cur.rows && prev.rows

  return (
    <div className="flex flex-col gap-4">
      <Clock />
      <DayPicker day={day} onDay={setDay} />
      {err ? <div className="card p-4"><LoadError onRetry={() => { cur.reload(); prev.reload() }} /></div> : !ready ? (
        <div className="flex flex-col gap-4">
          <div className="h-[150px] rounded-2xl bg-surface2 animate-pulse" />
          <div className="h-[210px] rounded-2xl bg-surface2 animate-pulse" />
          <div className="h-[260px] rounded-2xl bg-surface2 animate-pulse" />
        </div>
      ) : (
        <>
          <Compare cur={cur.rows!} prev={prev.rows!} isToday={isToday} nowSod={nowSod} day={day} />
          <HourChart cur={cur.rows!} prev={prev.rows!} isToday={isToday} nowHour={Math.floor(nowSod / 3600)} nowSod={nowSod} />
          <List rows={cur.rows!} fresh={fresh} />
        </>
      )}
    </div>
  )
}
