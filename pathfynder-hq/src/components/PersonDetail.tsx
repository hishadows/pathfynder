import { Card, RouteName } from './ui'
import WaButton from './WaButton'
import type { Person } from '../lib/api'
import { rideHref } from '../lib/route'
import { dayOfTs, fmtDay, fmtStamp, hourLabel } from '../lib/time'
import { num } from '../lib/format'
import { fmtPrice } from './RideDetail'

const DAY_NAMES = ['Sundays', 'Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays', 'Saturdays']

export const personSub = (p: Person) =>
  `${p.role === 'driver' ? 'Driver' : p.role === 'rider' ? 'Rider' : 'Poster'} · first seen ${fmtDay(dayOfTs(p.first_ts))}`

function pattern(p: Person) {
  const u = p.usual
  if (!u) return ''
  const parts = [
    u.dows.length ? u.dows.map((d) => DAY_NAMES[d % 7]).join(' and ') : '',
    u.hour !== null ? `leaves about ${hourLabel(u.hour)}` : '',
    [u.seats ? `usually ${u.seats} ${u.seats === 1 ? 'seat' : 'seats'}` : '', u.price ? `at ${fmtPrice(u.price)}` : ''].filter(Boolean).join(' '),
  ].filter(Boolean)
  const text = parts.join(', ')
  return text ? `${text[0].toUpperCase()}${text.slice(1)}.` : ''
}

export function PersonNumbers({ p, short }: { p: Person; short?: boolean }) {
  const driver = p.role === 'driver'
  const city = p.top?.b?.split(' ')[0]
  return (
    <div className="big-three">
      <div><b>{num(p.posts30)}</b><span>{short ? 'posts' : 'posts in 30 days'}</span></div>
      <div><b>{num(driver ? p.offered30 : p.asked30)}</b><span>{driver ? (short ? 'offers' : 'ride offers') : (short ? 'asks' : 'ride asks')}</span></div>
      {p.top && <div><b>{num(p.top.trips)}</b><span>{short ? `${city} trips` : `trips to ${city}`}</span></div>}
    </div>
  )
}

export function Pattern({ p }: { p: Person }) {
  const text = pattern(p)
  return (
    <>
      {p.top && <RouteName a={p.top.a} b={p.top.b} size="lg" />}
      {text && <span>{text}</span>}
      {p.groups.length > 0 && <span className="quiet">Posts in {p.groups.join(', ')}</span>}
    </>
  )
}

export function Posts({ p }: { p: Person }) {
  return (
    <div className="rows">
      {p.posts.map((post) => (
        <a className="row" key={post.ref} href={rideHref(post.ref)}>
          <span className="row-main">
            <span className="row-title">{fmtStamp(post.ts)}</span>
            <span className="quiet">{post.message || `${post.a ?? 'Unknown'} → ${post.b ?? 'Unknown'}`}</span>
          </span>
        </a>
      ))}
    </div>
  )
}

/** The phone page: numbers and button, usual pattern, posts. */
export default function PersonCards({ p }: { p: Person }) {
  return (
    <>
      <Card>
        <PersonNumbers p={p} />
        {p.has_wa && <><WaButton refId={p.ref} /><span className="note">Opens WhatsApp. The number stays hidden here.</span></>}
      </Card>
      {(p.top || p.usual) && <Card title="Usual pattern"><Pattern p={p} /></Card>}
      <Card title="Posts" aside="newest first"><Posts p={p} /></Card>
    </>
  )
}
