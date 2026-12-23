import { useState } from 'react'
import Icon from '../components/Icon'
import StoppedNote from '../components/StoppedNote'
import { DayCurve, RangeCurve } from '../components/charts'
import { Card, Empty, Legend, LinkButton, Part, RoleTag, RouteName, SkeletonCard, ErrorCard } from '../components/ui'
import { beforeLabel, RouteList, seatLegend } from '../components/RouteParts'
import { HeaderIcons, Pills, SearchPill } from '../components/Shell'
import { fetchFeed, fetchNow, fetchSummary, platformLabel, PLATFORMS, type NowData, type Summary } from '../lib/api'
import { queryKey, useQuery, useStore } from '../lib/store'
import { useData } from '../lib/useData'
import { lateSources, useNeeds, useNowData, useRoutesData, type Need } from '../lib/needs'
import { href, rideHref, routeHref } from '../lib/route'
import { useClock, useDesktop } from '../lib/hooks'
import {
  addDays, dayCount, daysBetween, fmtDayLong, fmtSeen, fmtTimeSec, hourLabel, hourSpan, todayStr,
  weekdayLong, weekdayShort,
} from '../lib/time'
import { num, pctChange, plural, ratio, signed, signedPct } from '../lib/format'

const seatsLine = (short: number, past: boolean) =>
  short ? `${num(short)} ${short === 1 ? 'rider' : 'riders'} ${past ? 'had' : short === 1 ? 'has' : 'have'} no seat` : ''

function sentence(total: number, base: number, versus: string, short: number, past: boolean) {
  const p = pctChange(total, base)
  const start = p === null ? `${plural(total, 'request')}${past ? '' : ' so far'}`
    : p === 0 ? `The same as ${versus}` : `${Math.abs(p)}% ${p > 0 ? 'ahead of' : 'behind'} ${versus}`
  if (!short) return `${start}. ${past ? 'Every busy route had seats' : 'Every busy route has seats'}`
  return `${start}, ${p !== null && p < 0 ? 'and' : 'but'} ${seatsLine(short, past)}`
}

function Bars({ items }: { items: [string, number][] }) {
  const max = Math.max(...items.map((i) => i[1]), 1)
  return (
    <div className="hero-bars">
      {items.map(([label, n], i) => (
        <div key={label}>
          <span>{label}</span><b>{num(n)}</b>
          <span className="meter"><span className={i ? 'other' : ''} style={{ width: `${(n / max) * 100}%` }} /></span>
        </div>
      ))}
    </div>
  )
}

/** The green top of the screen: date and clock, the answer in one sentence, the day as a road. */
function Hero({ title, chart, bars }: { title: string; chart: React.ReactNode; bars: React.ReactNode }) {
  const desktop = useDesktop()
  const q = useQuery('main')
  const clock = useClock()
  const day = q.start === q.end ? fmtDayLong(q.start) : q.label
  if (desktop) {
    return (
      <header className="hero hero-now">
        <div className="hero-row">
          <span className="hero-date">{day}{q.end === todayStr() && <> · <b>{fmtTimeSec(clock)}</b></>}</span>
          <Pills /><SearchPill />
        </div>
        <div className="hero-split">
          <div><h1>{title}</h1>{bars}</div>
          <div>{chart}</div>
        </div>
      </header>
    )
  }
  return (
    <header className="hero hero-now">
      <div className="hero-row">
        <div className="hero-date">Pathy HQ · {day}{q.end === todayStr() && <b>{fmtTimeSec(clock)}</b>}</div>
        <HeaderIcons />
      </div>
      <h1>{title}</h1>
      {chart}
      {bars}
      <div className="pills"><Pills /></div>
    </header>
  )
}

function NeedsYou({ needs }: { needs: Need[] }) {
  const { setDrivers } = useStore()
  const desktop = useDesktop()
  if (!needs.length) {
    return (
      <Empty icon="check" title="Nothing needs you" text="Every busy route has seats and all sources are working.">
        <LinkButton href={href('routes')}>See routes</LinkButton>
      </Empty>
    )
  }
  return (
    <Card title="Needs you" aside={plural(needs.length, 'thing')}>
      <div className="rows">
        {needs.map((n) => (
          <div className="row need" key={n.key}>
            <span className="need-icon"><Icon name={n.kind === 'route' ? 'route' : 'data'} /></span>
            <span className="row-main"><span className="row-title">{n.title}</span><span className="quiet">{n.sub}</span></span>
            {n.route
              ? <button type="button" className="btn btn-soft" onClick={() => desktop ? location.assign(routeHref(n.route!.a, n.route!.b)) : setDrivers({ a: n.route!.a, b: n.route!.b })}><span>Get drivers</span></button>
              : <a className="btn btn-soft" href="#sources"><span>Check</span></a>}
          </div>
        ))}
      </div>
    </Card>
  )
}

interface Stat { label: string; value: string; delta: string; tone: 'good' | 'warn' | 'plain'; sub: string }
const Stats = ({ items }: { items: Stat[] }) => (
  <div className="stats">
    {items.map((s) => (
      <div className="card stat" key={s.label}>
        <span className="quiet">{s.label}</span>
        <b>{s.value}</b>
        <span className={`delta ${s.tone}`}>{s.delta}</span>
        <span className="quiet">{s.sub}</span>
      </div>
    ))}
  </div>
)

function change(now: number, before: number, versus: string, upIsBad = false): Pick<Stat, 'delta' | 'tone'> {
  const p = pctChange(now, before)
  if (p === null) return { delta: '', tone: 'plain' }
  return { delta: `${signedPct(p)} ${versus}`, tone: p === 0 ? 'plain' : p > 0 !== upIsBad ? 'good' : 'warn' }
}

const seatShare = (routeRiders: number, short: number) =>
  routeRiders > 0 ? `${Math.round(((routeRiders - short) / routeRiders) * 100)}% have a seat` : ''

function HourByHour({ d, compare, compareName }: { d: NowData; compare: number[]; compareName: string }) {
  const [picked, setPicked] = useState<number | null>(null)
  const { platforms } = useStore()
  const leftOut = d.compared && (!platforms.length || platforms.includes('poparide')) && !d.compared.includes('poparide')
  const comparedNames = d.compared?.map(platformLabel).join(' and ')
  const nowH = d.is_today ? Math.floor(d.now_sec / 3600) : 23
  const totals = d.hours.map((h) => h.riders + h.drivers)
  const passed = totals.slice(0, nowH + 1)
  const busiest = passed.indexOf(Math.max(...passed))
  const sel = picked ?? Math.max(busiest, 0)
  const max = Math.max(1, ...totals, ...compare)
  const h = d.hours[sel]
  const info = h && `${hourLabel(sel)} · ${sel > nowH ? '' : `${plural(h.riders, 'rider')}, ${plural(h.drivers, 'driver')} · `}${compareName.toLowerCase().startsWith('usual') ? 'usual' : compareName.toLowerCase()} ${Math.round(compare[sel])}`

  let next = -1
  for (let i = nowH + 1; i < 24; i++) if (next < 0 || compare[i] > compare[next]) next = i
  const done = d.is_today ? nowH : 24
  let quiet = -1
  for (let i = 0; i + 1 < done; i++) if (quiet < 0 || totals[i] + totals[i + 1] < totals[quiet] + totals[quiet + 1]) quiet = i
  const low = quiet < 0 ? [] : [totals[quiet], totals[quiet + 1]].sort((a, b) => a - b)

  const tiles: [string, string, string][] = []
  if (busiest >= 0) tiles.push([d.is_today ? 'Busiest so far' : 'Busiest', hourSpan(busiest, busiest + 1), plural(totals[busiest], 'request')])
  if (next >= 0 && d.is_today) tiles.push(['Next peak, usually', hourSpan(next, next + 1), plural(Math.round(d.hours[next].usual), 'request')])
  if (quiet >= 0) tiles.push(['Quietest', hourSpan(quiet, quiet + 2), low[0] === low[1] ? plural(low[0], 'request') : `${low[0]} to ${low[1]} requests`])
  if (d.is_today) tiles.push(['This hour', `${totals[nowH]} vs ${Math.round(d.hours[nowH]?.usual ?? 0)} usual`, plural(60 - Math.floor((d.now_sec % 3600) / 60), 'minute') + ' left'])

  return (
    <Card title="Hour by hour" aside={info}>
      <div className="hours" role="group" aria-label={`Requests by hour, with ${compareName} behind`}>
        {d.hours.map((row, i) => (
          <button key={i} type="button" className={i === sel ? 'on' : ''} aria-pressed={i === sel}
            aria-label={`${hourLabel(i)}: ${i > nowH ? '' : `${row.riders} riders, ${row.drivers} drivers, `}${compareName} ${Math.round(compare[i])}`}
            onClick={() => setPicked(i)} onMouseEnter={() => setPicked(i)}>
            <span className="usual" style={{ height: `${(compare[i] / max) * 100}%` }} />
            {i <= nowH && <>
              <span className="r" style={{ height: `${(row.riders / max) * 100}%` }} />
              <span className="d" style={{ bottom: `${(row.riders / max) * 100}%`, height: `${(row.drivers / max) * 100}%` }} />
            </>}
          </button>
        ))}
      </div>
      <div className="between quiet hours-ticks" aria-hidden="true"><span>12 AM</span><span>6 AM</span><span>12 PM</span><span>6 PM</span><span>11 PM</span></div>
      <Legend items={[['Riders', 'rider'], ['Drivers', 'driver'], [compareName, 'usual']]} />
      {leftOut && <span className="quiet">{comparedNames && `${comparedNames}. `}Poparide arrives in batches, so it is counted on its own.</span>}
      <div className="tiles">
        {tiles.map(([k, v, sub]) => <div key={k}><span className="quiet">{k}</span><b>{v}</b><span className="quiet">{sub}</span></div>)}
      </div>
    </Card>
  )
}

function ShortRoutes({ max }: { max: number }) {
  const q = useQuery('main')
  const load = useRoutesData()
  return (
    <Part load={load} what="routes">
      {(d) => {
        const rows = d.rows.filter((r) => r.short > 0).slice(0, max)
        return (
          <Card title="Routes short of drivers" aside={<a className="link" href="#routes">All {num(d.total_routes)} routes</a>}>
            {rows.length ? <>{seatLegend}<RouteList rows={rows} max={rows[0].riders} period={q} /></>
              : <span className="quiet">Every route has seats.</span>}
          </Card>
        )
      }}
    </Part>
  )
}

function JustPosted() {
  const q = useQuery('main')
  const load = useData(`just:${queryKey(q)}`, () => fetchFeed(q, { role: null, only: [], leaves: null, search: '', limit: 4 }), 30)
  return (
    <Part load={load} what="new rides">
      {(d) => (
        <Card title="Just posted" aside={<a className="link" href="#rides">All {num(d.total)}</a>}>
          <div className="rows">
            {d.rows.map((r) => (
              <a className="row just" key={r.ref} href={rideHref(r.ref)}>
                <span className="inline">
                  <span className="time">{r.ts && (q.start === q.end ? fmtTimeSec(r.ts) : fmtSeen(r.ts))}</span>
                  <RoleTag role={r.role} />
                  <span className="quiet push">{platformLabel(r.platform)}</span>
                </span>
                <RouteName a={r.a} b={r.b} size="sm" />
              </a>
            ))}
            {!d.rows.length && <span className="quiet">Nothing posted yet.</span>}
          </div>
        </Card>
      )}
    </Part>
  )
}

function SourcesCard({ now }: { now: NowData }) {
  const { platforms } = useStore()
  return (
    <Card title="Where posts come from" aside={<a className="link" href="#sources">Sources</a>}>
      <div className="source-lines">
        {now.platforms.filter((p) => !platforms.length || platforms.includes(p.platform))
          .sort((a, b) => PLATFORMS.findIndex((x) => x.key === a.platform) - PLATFORMS.findIndex((x) => x.key === b.platform))
          .map((p) => (
            <div key={p.platform}>
              <span className={p.late ? 'amber-text' : 'green-text'}><Icon name={p.late ? 'warn' : 'check'} size={18} /></span>
              <span>{platformLabel(p.platform)}<span className="sr-only">{p.late ? ', late' : ', working'}</span></span>
              <span className={p.late ? 'quiet amber-text' : 'quiet'}>{p.last_ts ? `last ${fmtSeen(p.last_ts)}` : ''}</span>
              <b>{num(p.total)}</b>
            </div>
          ))}
      </div>
    </Card>
  )
}

function OnPathfynder({ items, when }: { items: [string, number, number | null, string][]; when: string }) {
  return (
    <Card title="On Pathfynder itself" aside={when}>
      <div className="three">
        {items.map(([label, n, diff, to]) => (
          <a key={label} href={to}>
            <b>{num(n)}</b>
            <span className="quiet">{label}</span>
            {diff !== null && <span className={`delta ${diff > 0 ? 'good' : diff < 0 ? 'warn' : 'plain'}`}>{signed(diff)} vs {when === 'today' ? 'yest.' : 'before'}</span>}
          </a>
        ))}
      </div>
    </Card>
  )
}

function Layout({ note, stats, needs, main, side, tail }: { note?: React.ReactNode; stats: React.ReactNode; needs: React.ReactNode; main: React.ReactNode[]; side: React.ReactNode[]; tail: React.ReactNode[] }) {
  const desktop = useDesktop()
  if (desktop) {
    return (
      <main>
        {note}
        {stats}
        <div className="columns">
          <div className="col-wide">{needs}{main}{tail}</div>
          <div className="col-side">{side}</div>
        </div>
      </main>
    )
  }
  return <main>{note}{needs}{stats}{main}{side}{tail}</main>
}

/** One day: today live, or a past day. */
function DayView() {
  const q = useQuery('main')
  const { compare, platforms } = useStore()
  const desktop = useDesktop()
  const day = q.start
  const load = useNowData(day)
  const lastDay = addDays(day, -7)
  // "Last <weekday>" is that day's own numbers, cut at the same hour.
  const lastLoad = useData(compare === 'last' ? `now:${lastDay}:${platforms}:${q.area}` : null, () => fetchNow(lastDay, platforms, q.area))
  const needs = useNeeds()
  const d = load.data

  if (!d) {
    return (
      <>
        <header className="hero hero-now">
          <div className="hero-row"><div className="hero-date">Pathy HQ · {fmtDayLong(day)}</div>{!desktop && <HeaderIcons />}</div>
          <h1>{load.failedAt ? "Couldn't count the requests" : day === todayStr() ? "Counting today's requests…" : 'Counting requests…'}</h1>
          <svg viewBox="0 0 358 190" width="100%" height="190" preserveAspectRatio="none" aria-hidden="true">
            <path d="M2 166C120 160 180 120 356 60" fill="none" stroke="var(--hero-dim)" strokeWidth="2" strokeDasharray="7 7" />
          </svg>
          <div className="pills"><Pills /></div>
        </header>
        <main>
          {load.failedAt
            ? <ErrorCard what="the day" retry={load.retry} />
            : <><SkeletonCard /><div className="stats">{[0, 1, 2, 3].map((i) => <SkeletonCard key={i} rows={0} />)}</div></>}
        </main>
      </>
    )
  }

  const past = !d.is_today
  const nowH = d.is_today ? d.now_sec / 3600 : 24
  const hours = d.hours.map((h) => h.riders + h.drivers)
  const usualName = `Usual ${weekdayLong(day)}`
  const lastHours = lastLoad.data?.hours.map((h) => h.riders + h.drivers)
  const lastCut = lastHours?.reduce((sum, v, i) => sum + v * Math.max(0, Math.min(1, nowH - i)), 0)

  let versus = `a usual ${weekdayLong(day)}`
  let base = d.usual.total, full = d.usual.full
  let line = d.hours.map((h) => h.usual)
  let shortName = `usual`, barName = `Usual ${weekdayShort(day)}`, legend = usualName
  if (compare === 'yesterday') {
    versus = past ? 'the day before' : 'yesterday'
    base = d.yesterday.total; full = d.yesterday.full
    line = d.hours.map((h) => h.yesterday)
    shortName = past ? 'day before' : 'yesterday'; barName = 'Yesterday'; legend = 'Yesterday'
  } else if (compare === 'last' && lastHours) {
    versus = `last ${weekdayLong(day)}`
    base = Math.round(lastCut!); full = lastLoad.data!.today.total
    line = lastHours
    shortName = `last ${weekdayShort(day)}`; barName = `Last ${weekdayShort(day)}`; legend = `Last ${weekdayLong(day)}`
  }

  const total = d.today.total
  const projected = d.is_today && base > 0 ? Math.round(total + (full - base) * (total / base)) : null
  const summary = `Requests ${past ? 'that day' : 'so far today'}: ${num(total)}. ${versus} had ${num(base)}${past ? '' : ' by now'} and ${num(full)} by midnight.${projected ? ` On pace for about ${num(projected)}.` : ''}`
  const perDriver = ratio(d.today.riders, d.today.drivers)

  const stats = (
    <Stats items={[
      { label: 'Riders asking', value: num(d.today.riders), ...change(d.today.riders, d.yesterday.riders, past ? 'vs day before' : 'vs yesterday'), sub: seatShare(d.short.route_riders, d.short.now) },
      { label: 'Drivers offering', value: num(d.today.drivers), ...change(d.today.drivers, d.yesterday.drivers, past ? 'vs day before' : 'vs yesterday'), sub: `about ${num(d.short.seats)} seats` },
      { label: 'Riders without a seat', value: num(d.short.now), ...change(d.short.now, d.short.yesterday, past ? 'vs day before' : 'vs yesterday', true), sub: `on ${plural(d.short.routes, 'route')}` },
      {
        label: 'Riders per driver', value: perDriver ?? '—', tone: 'plain',
        delta: ratio(d.yesterday.riders, d.yesterday.drivers) ? `was ${ratio(d.yesterday.riders, d.yesterday.drivers)} ${past ? 'the day before' : 'yesterday'}` : '',
        sub: ratio(d.usual.riders, d.usual.drivers) ? `usual is ${ratio(d.usual.riders, d.usual.drivers)}` : '',
      },
    ]} />
  )
  const hq = d.hq
  return (
    <>
      <Hero
        title={sentence(total, base, versus, d.short.now, past)}
        chart={<DayCurve hours={hours} compare={line} hoursDone={nowH} total={total} projected={projected} compareTotal={full} compareLabel={shortName} tall={desktop} label={summary} />}
        bars={<Bars items={[[past ? weekdayShort(day) : 'Today', total], [past ? 'Day before' : 'Yesterday', d.yesterday.total], [compare === 'last' && lastHours ? barName : `Usual ${weekdayShort(day)}`, compare === 'last' && lastHours ? base : d.usual.total]]} />} />
      {load.failedAt && <div className="pad-top"><ErrorCard what="new numbers" at={load.at} retry={load.retry} /></div>}
      <Layout
        stats={stats}
        needs={past ? null : needs.ready ? <NeedsYou key="needs" needs={needs.list} /> : <SkeletonCard key="needs" />}
        main={[<HourByHour key="hours" d={d} compare={line} compareName={legend} />]}
        side={[<ShortRoutes key="short" max={desktop ? 5 : 4} />, <JustPosted key="just" />]}
        tail={desktop
          ? [<OnPathfynderDay key="hq" hq={hq} past={past} />, <SourcesCard key="src" now={d} />]
          : [<SourcesCard key="src" now={d} />, <OnPathfynderDay key="hq" hq={hq} past={past} />]} />
    </>
  )
}

const OnPathfynderDay = ({ hq, past }: { hq: NowData['hq']; past: boolean }) => (
  <OnPathfynder when={past ? 'that day' : 'today'} items={[
    ['Driver trips', hq.trips, hq.trips - hq.trips_y, '#people/trips'],
    ['Web bookings', hq.bookings, hq.bookings - hq.bookings_y, '#people/bookings'],
    ['Telegram joins', hq.telegram, hq.telegram - hq.telegram_y, '#people/telegram'],
  ]} />
)

/** Several days: this range against the same number of days before it. */
function RangeView() {
  const q = useQuery('main')
  const desktop = useDesktop()
  const n = dayCount(q.start, q.end)
  const prevQ = { ...q, start: addDays(q.start, -n), end: addDays(q.start, -1) }
  const hasPrev = q.label !== 'All time'
  const load = useData(`sum:${queryKey(q)}`, () => fetchSummary(q), 30)
  const prevLoad = useData(hasPrev ? `sum:${queryKey(prevQ)}` : null, () => fetchSummary(prevQ))
  const nowLoad = useNowData(todayStr())
  const needs = useNeeds()
  const { platforms } = useStore()
  const d = load.data
  const prev: Summary | undefined = hasPrev ? prevLoad.data : undefined
  const perDay = (s: Summary | undefined, from: string) => {
    if (!s) return []
    const by = new Map(s.daily.map((x) => [x.day, x.riders + x.drivers]))
    return daysBetween(from, addDays(from, n - 1)).map((day) => by.get(day) ?? 0)
  }

  if (!d) {
    return (
      <>
        <header className="hero hero-now">
          <div className="hero-row"><div className="hero-date">Pathy HQ · {q.label}</div>{!desktop && <HeaderIcons />}</div>
          <h1>Counting requests…</h1>
          <div className="pills"><Pills /></div>
        </header>
        <main>{load.failedAt ? <ErrorCard what="this range" retry={load.retry} /> : <><SkeletonCard /><SkeletonCard /></>}</main>
      </>
    )
  }

  const t = d.totals, b = prev?.totals
  const headline = b && pctChange(t.total, b.total) !== null
    ? sentence(t.total, b.total, `the ${n} days before`, t.short, true)
    : `${plural(t.total, 'request')} in ${n} days. ${t.short ? seatsLine(t.short, true) : 'Every busy route had seats'}`
  const series = perDay(d, q.start)
  const lateNow = lateSources(nowLoad.data, platforms)
  const rangeNeeds = [...needs.list.filter((x) => x.kind === 'route'), ...needs.list.filter((x) => x.kind === 'source' && lateNow.some((l) => l.platform === x.key))]

  return (
    <>
      <Hero title={headline}
        chart={<RangeCurve now={series} before={perDay(prev, prevQ.start)} tall={desktop}
          label={`${num(t.total)} requests in ${n} days, ${num(Math.round(t.total / n))} a day.${b ? ` The ${n} days before had ${num(b.total)}.` : ''}`} />}
        bars={<Bars items={[[q.label, t.total], ...(b ? [['Before', b.total] as [string, number]] : []), ['Per day', Math.round(t.total / n)]]} />} />
      <Layout
        note={<StoppedNote daily={d.daily} start={q.start} end={q.end} platforms={platforms} />}
        stats={<Stats items={[
          { label: 'Riders asking', value: num(t.riders), ...change(t.riders, b?.riders ?? 0, beforeLabel(q)), sub: seatShare(t.route_riders, t.short) },
          { label: 'Drivers offering', value: num(t.drivers), ...change(t.drivers, b?.drivers ?? 0, beforeLabel(q)), sub: `about ${num(t.seats)} seats` },
          { label: 'Riders without a seat', value: num(t.short), ...change(t.short, b?.short ?? 0, beforeLabel(q), true), sub: `${num(Math.round(t.short / n))} a day` },
          { label: 'Riders per driver', value: ratio(t.riders, t.drivers) ?? '—', tone: 'plain', delta: b && ratio(b.riders, b.drivers) ? `was ${ratio(b.riders, b.drivers)} before` : '', sub: `${num(Math.round(t.total / n))} requests a day` },
        ]} />}
        needs={needs.ready ? <NeedsYou key="needs" needs={rangeNeeds} /> : <SkeletonCard key="needs" />}
        main={[]}
        side={[<ShortRoutes key="short" max={desktop ? 5 : 4} />, <JustPosted key="just" />]}
        tail={[
          nowLoad.data && <SourcesCard key="src" now={{ ...nowLoad.data, platforms: nowLoad.data.platforms.map((p) => ({ ...p, total: d.by_platform.find((x) => x.platform === p.platform)?.total ?? 0 })) }} />,
          <OnPathfynder key="hq" when={q.label.toLowerCase()} items={[
            ['Driver trips', t.trips, b ? t.trips - b.trips : null, '#people/trips'],
            ['Web bookings', t.bookings, b ? t.bookings - b.bookings : null, '#people/bookings'],
            ['Telegram joins', t.telegram, b ? t.telegram - b.telegram : null, '#people/telegram'],
          ]} />,
        ]} />
    </>
  )
}

export default function Now() {
  const q = useQuery('main')
  return q.start === q.end ? <DayView /> : <RangeView />
}
