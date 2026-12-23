import { useState } from 'react'
import Sheet from './Sheet'
import { Button, Part, RouteName } from './ui'
import { fetchRoute, type RouteDetail } from '../lib/api'
import { queryKey, useQuery, useStore } from '../lib/store'
import { useData } from '../lib/useData'
import { copyAndOpenWhatsApp, GET_DRIVERS_LINK } from '../lib/wa'
import { todayStr } from '../lib/time'
import { num, plural } from '../lib/format'

/** The message, the groups to post it in, and the button. You send it yourself. */
export function DriverMessage({ route, today }: { route: RouteDetail; today: boolean }) {
  const n = route.short > 0 ? route.short : route.riders
  const standard = `Driving ${route.a} to ${route.b}${today ? ' today' : ''}? ${n === 1 ? '1 rider is' : `${num(n)} riders are`} looking for a seat. Message us to add your trip: ${GET_DRIVERS_LINK}`
  const [edited, setEdited] = useState<string | null>(null)
  const text = edited ?? standard
  return (
    <>
      <div className="bubble-wrap">
        <textarea className="bubble mine" aria-label="Message to post" value={text} rows={5} onChange={(e) => setEdited(e.target.value)} />
      </div>
      {route.groups.length > 0 && (
        <div>
          <span className="group-title">Post it in</span>
          <div className="rows">
            {route.groups.map((g) => (
              <div className="row center" key={g.name}>
                <span className="row-main">
                  <span className="row-title plain">{g.name}</span>
                  <span className="quiet">{g.drivers > 0 ? `${plural(g.drivers, 'driver')} active this month` : `${plural(g.posts, 'post')} this month`}</span>
                </span>
                {g.link && <a className="btn btn-soft" href={g.link} target="_blank" rel="noopener noreferrer"><span>Open</span></a>}
              </div>
            ))}
          </div>
        </div>
      )}
      <Button variant="wa" icon="chat" onClick={() => copyAndOpenWhatsApp(text)}>Copy and open WhatsApp</Button>
      <span className="note pull">You send it yourself. The bot never messages anyone first.</span>
    </>
  )
}

export default function GetDriversSheet() {
  const { drivers, setDrivers } = useStore()
  const q = useQuery('main')
  const { a, b } = drivers!
  const load = useData(`route:${a}>${b}:${queryKey(q)}`, () => fetchRoute(a, b, q))
  const today = q.start === todayStr()
  const route = load.data
  return (
    <Sheet title="Get drivers" onClose={() => setDrivers(null)}>
      <div className="group">
        <RouteName a={a} b={b} size="xl" />
        {route && route.short > 0 && (
          <span className="amber-text strong">{route.short === 1 ? '1 rider has' : `${num(route.short)} riders have`} no seat{today ? ' today' : ''}</span>
        )}
      </div>
      <Part load={load} what="this route">{(r) => <DriverMessage route={r} today={today} />}</Part>
    </Sheet>
  )
}
