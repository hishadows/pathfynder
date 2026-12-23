import { useState } from 'react'
import { Avatar, Button, Card, Legend, RouteName, SplitBar, Tag } from './ui'
import WaButton from './WaButton'
import Icon from './Icon'
import { Heat, PairBars } from './charts'
import type { RouteDetail, RouteRow } from '../lib/api'
import { rideHref, routeHref } from '../lib/route'
import { dayCount, dayOfTs, fmtDay, fmtRideWhen, fmtSeen, weekdayShort } from '../lib/time'
import { num, pctChange, plural, signedPct } from '../lib/format'

export interface Period { start: string; end: string }
export const beforeLabel = (p: Period) => (dayCount(p.start, p.end) === 1 ? `vs last ${weekdayShort(p.start)}` : 'vs before')

/** A percent, "new" for a route not seen before, or "0 last week" when there is nothing to divide by. */
export function weekChange(riders: number, prev: number, isNew = false): string {
  const c = pctChange(riders, prev)
  if (c !== null) return signedPct(c)
  if (riders <= 0) return ''
  return isNew ? 'new' : '0 last week'
}
const withPeriod = (change: string, period: Period) => (change.endsWith('%') ? `${change} ${beforeLabel(period)}` : change)

export const ShortTag = ({ short, riders }: { short: number; riders: number }) =>
  short > 0 ? <Tag tone="amber">{num(short)} short</Tag> : riders > 0 ? <Tag tone="green">Covered</Tag> : null

export const seatLegend = <Legend items={[['Riders with a seat', 'rider'], ['Riders without', 'short']]} />

export function RouteList({ rows, max, period }: { rows: RouteRow[]; max: number; period: Period }) {
  return (
    <div className="rows">
      {rows.map((r) => {
        const change = weekChange(r.riders, r.prev_riders, r.is_new)
        return (
          <a key={`${r.a}>${r.b}`} className="row route-row" href={routeHref(r.a, r.b)}>
            <span className="between center"><RouteName a={r.a} b={r.b} /><ShortTag short={r.short} riders={r.riders} /></span>
            <SplitBar riders={r.riders} short={r.short} max={max} />
            <span className="between quiet">
              <span>{plural(r.riders, 'rider')} · {plural(r.drivers, 'driver')}</span>
              <span>{withPeriod(change, period)}</span>
            </span>
          </a>
        )
      })}
    </div>
  )
}

export function RouteNumbers({ r, today }: { r: RouteDetail; today: boolean }) {
  const when = today ? ' today' : ''
  return (
    <div className="big-three">
      <div><b>{num(r.riders)}</b><span>riders{when}</span></div>
      <div><b>{num(r.drivers)}</b><span>drivers{when}</span></div>
      <div><b className={r.short ? 'amber-text' : ''}>{num(r.short)}</b><span>without a seat</span></div>
    </div>
  )
}

export function Last14({ r, period }: { r: RouteDetail; period: Period }) {
  const change = weekChange(r.riders, r.prev_riders)
  return (
    <Card title="Last 14 days" aside={withPeriod(change, period)}>
      <PairBars
        items={r.days.map((d) => ({ ...d, title: `${fmtDay(d.day)}: ${d.riders} riders, ${d.drivers} drivers` }))}
        ticks={r.days.map((d, i) => (i % 2 === 0 || i === r.days.length - 1 ? String(Number(d.day.slice(8))) : ''))}
        label={`Riders and drivers per day: ${r.days.map((d) => `${fmtDay(d.day)} ${d.riders} and ${d.drivers}`).join(', ')}`} />
      <Legend items={[['Riders', 'rider'], ['Drivers', 'driver']]} />
    </Card>
  )
}

export function Waiting({ r }: { r: RouteDetail }) {
  const [all, setAll] = useState(false)
  const list = all ? r.waiting : r.waiting.slice(0, 3)
  return (
    <Card title="Riders waiting" aside={r.waiting.length > 3 &&
      <button type="button" className="link" aria-expanded={all} onClick={() => setAll(!all)}>{all ? 'Show fewer' : `All ${r.waiting.length}`}</button>}>
      {!r.waiting.length && <span className="quiet">No rider posts in this range.</span>}
      <div className="rows">
        {list.map((w) => (
          <a key={w.ref} className="row person-row" href={rideHref(w.ref)}>
            <Avatar name={w.name} tone="blue" />
            <span className="row-main">
              <span className="row-title">{w.name ?? 'Unknown'}</span>
              <span className="quiet">{[fmtRideWhen(w.ride_date, w.ride_time), `asked ${fmtSeen(w.ts)}`].filter(Boolean).join(' · ')}</span>
            </span>
          </a>
        ))}
      </div>
    </Card>
  )
}

export function RouteDrivers({ r }: { r: RouteDetail }) {
  return (
    <Card title="Drivers who do this route" aside={`${num(r.route_drivers_total)} in 30 days`}>
      {!r.route_drivers.length && <span className="quiet">No drivers on this route in 30 days.</span>}
      <div className="rows">
        {r.route_drivers.slice(0, 8).map((d) => (
          <div key={d.ref} className="row person-row">
            <Avatar name={d.name} tone="green" />
            <a className="row-main" href={rideHref(d.ref)}>
              <span className="row-title">{d.name ?? 'Unknown'}</span>
              <span className="quiet">{plural(d.trips, 'trip')} · last drove {fmtDay(dayOfTs(d.last_ts))}</span>
            </a>
            {d.platform === 'whatsapp'
              ? <WaButton refId={d.ref} name={d.name} round />
              : <a className="icon-btn" href={rideHref(d.ref)} aria-label={`Open ${d.name ?? 'driver'}'s post`}><Icon name="right" /></a>}
          </div>
        ))}
      </div>
    </Card>
  )
}

export function WhenLeaving({ r }: { r: RouteDetail }) {
  return <Card title="When riders want to leave" aside="last 30 days"><Heat heat={r.heat} /></Card>
}

export function GoodToKnow({ r }: { r: RouteDetail }) {
  const facts: [string, React.ReactNode, string][] = []
  if (r.price) facts.push(['Price seen', `$${r.price.median} a seat`, r.price.source])
  if (r.back) facts.push(['Way back', <a href={routeHref(r.b, r.a)}>{r.b} → {r.a}</a>, `${plural(r.back.riders, 'rider')}, ${plural(r.back.drivers, 'driver')}`])
  if (r.close.length) facts.push(['Close by', `${plural(r.close[0].drivers, 'driver')} to ${r.close[0].b}`, 'pass within 20 km'])
  if (r.groups.length) facts.push(['Top group', r.groups[0].name, `${plural(r.groups[0].posts, 'post')} in 30 days`])
  if (!facts.length) return null
  return (
    <Card title="Good to know">
      <div className="rows">
        {facts.map(([k, v, sub]) => (
          <div className="row fact" key={k}><span>{k}</span><span>{v}<small>{sub}</small></span></div>
        ))}
      </div>
    </Card>
  )
}

export const GetDriversCta = ({ onClick }: { onClick: () => void }) => <Button onClick={onClick}>Get drivers for this route</Button>
