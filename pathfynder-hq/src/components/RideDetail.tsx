import { useState } from 'react'
import { Button, Part, RoleTag, RouteName, Tag } from './ui'
import WaButton from './WaButton'
import { fetchRide, platformLabel, type Ride } from '../lib/api'
import { useData } from '../lib/useData'
import { rideHref } from '../lib/route'
import { dayOfTs, fmtClockTime, fmtRideWhen, fmtStamp, fmtTimeSec, relDay, todayStr, weekdayLong } from '../lib/time'
import { plural } from '../lib/format'

export const fmtPrice = (p: string | number) => (/^\d/.test(String(p)) ? `$${p}` : String(p))

function fitText(f: Ride['fits'][number]) {
  const day = f.ride_date?.slice(0, 10)
  const when = day ? `${day === todayStr() ? 'today' : day > todayStr() ? weekdayLong(day) : relDay(day)} ` : ''
  return [
    f.kind === 'close' ? `To ${f.b ?? 'Unknown'}` : 'Same route',
    `${when}${fmtClockTime(f.ride_time)}`.trim(),
    f.seats ? plural(f.seats, 'seat') : '',
  ].filter(Boolean).join(' · ')
}

function Body({ ride }: { ride: Ride }) {
  const [copied, setCopied] = useState(false)
  const posted = dayOfTs(ride.ts) === todayStr() ? fmtTimeSec(ride.ts) : fmtStamp(ride.ts)
  const fields: [string, string | null | undefined][] = [
    ['Leaves', fmtRideWhen(ride.ride_date, ride.ride_time)],
    ['Posted by', ride.name ?? 'Unknown'],
    ['Group', ride.group],
    ['Repeats', ride.repeats],
    ['Priority', ride.priority],
    ['Conditions', ride.conditions],
    ['Pickup', ride.pickup],
    ['Drop-off', ride.dropoff],
    ['Seats', ride.seats ? String(ride.seats) : null],
    ['Price', ride.price ? fmtPrice(ride.price) : null],
    ['Location', /^(geocode_failed|skipped)/.test(ride.geo_status ?? '') ? 'Not found' : null],
  ]
  const copy = () => {
    void navigator.clipboard?.writeText(`${location.origin}${location.pathname}${rideHref(ride.ref)}`).then(() => setCopied(true)).catch(() => {})
  }
  return (
    <>
      <div className="inline">
        <RoleTag role={ride.role} />
        {ride.noseat && <Tag tone="amber">No seat yet</Tag>}
        <span className="quiet">{posted} · {platformLabel(ride.platform)}</span>
      </div>
      <RouteName a={ride.a} b={ride.b} size="xl" />
      <dl className="fields">
        {fields.filter(([, v]) => v).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
      </dl>
      {ride.message && (
        <div className="bubble-wrap">
          <div className="bubble"><span className="bubble-name">{ride.name ?? 'Unknown'}</span>{ride.message}</div>
        </div>
      )}
      {ride.fits.length > 0 && (
        <div className="group">
          <span className="group-title">{ride.role === 'driver' ? 'Riders who fit' : 'Drivers who fit'}</span>
          <div className="rows">
            {ride.fits.map((f) => (
              <a key={f.ref} className="row center fit" href={rideHref(f.ref)}>
                <span className="row-main">
                  <span className="row-title">{f.name ?? 'Unknown'}</span>
                  <span className="quiet">{fitText(f)}</span>
                </span>
                {f.kind === 'other_day' ? <Tag tone="grey">Other day</Tag> : <Tag tone="green">{f.kind === 'close' ? 'Passes by' : 'Same route'}</Tag>}
              </a>
            ))}
          </div>
        </div>
      )}
      <div className="sheet-actions">
        <div className="grow stack">
          {ride.has_wa && <WaButton refId={ride.ref} />}
          {ride.platform !== 'whatsapp' && ride.source_url && /^https?:\/\//.test(ride.source_url) && (
            <a className="btn btn-primary" href={ride.source_url} target="_blank" rel="noopener noreferrer"><span>Open post</span></a>
          )}
        </div>
        <Button variant="ghost" icon="copy" className="btn-round" onClick={copy} aria-label="Copy ride link">{''}</Button>
      </div>
      <span className="sr-only" role="status">{copied ? 'Link copied' : ''}</span>
      {copied && <span className="note pull" aria-hidden="true">Link copied</span>}
    </>
  )
}

export default function RideDetail({ refId }: { refId: string }) {
  const load = useData(`ride:${refId}`, () => fetchRide(refId))
  return <Part load={load} what="this ride">{(ride) => <Body key={ride.ref} ride={ride} />}</Part>
}
