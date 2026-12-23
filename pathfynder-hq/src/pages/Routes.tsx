import { useState } from 'react'
import { PageHeader } from '../components/Shell'
import { Card, Chip, Legend, Part, RouteName, SplitBar, Button } from '../components/ui'
import {
  GoodToKnow, Last14, RouteDrivers, RouteList, RouteNumbers, seatLegend, Waiting, weekChange, WhenLeaving,
} from '../components/RouteParts'
import { DriverMessage } from '../components/GetDrivers'
import { HBars } from '../components/charts'
import { fetchRoute, fetchSummary, type RouteRow } from '../lib/api'
import { queryKey, resolveRange, useQuery } from '../lib/store'
import { useData } from '../lib/useData'
import { useRoutesData } from '../lib/needs'
import { go, routeHref, type Route } from '../lib/route'
import { useDesktop } from '../lib/hooks'
import { todayStr, hourSpan } from '../lib/time'
import { num, plural } from '../lib/format'

type Sort = 'short' | 'riders' | 'growing' | 'new'
const TOP = 10

function sortRows(rows: RouteRow[], sort: Sort) {
  if (sort === 'riders') return [...rows].sort((a, b) => b.riders - a.riders)
  if (sort === 'growing') return rows.filter((r) => r.riders > r.prev_riders).sort((a, b) => (b.riders - b.prev_riders) - (a.riders - a.prev_riders))
  if (sort === 'new') return rows.filter((r) => r.is_new)
  return rows
}

function Table({ rows, max, selected }: { rows: RouteRow[]; max: number; selected: string }) {
  return (
    <div className="table-scroll">
      <table className="grid-table routes-table">
        <thead>
          <tr>
            <th scope="col">Route</th><th scope="col">Riders and seats</th><th scope="col" className="r">Riders</th>
            <th scope="col" className="r">Drivers</th><th scope="col" className="r">Short</th><th scope="col">Busy time</th>
            <th scope="col" className="r">Week change</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const id = `${r.a}>${r.b}`
            return (
              <tr key={id} className={id === selected ? 'selected' : ''} onClick={() => go(routeHref(r.a, r.b))}>
                <th scope="row">
                  <a href={routeHref(r.a, r.b)} aria-current={id === selected ? 'true' : undefined} onClick={(e) => e.stopPropagation()}>
                    <RouteName a={r.a} b={r.b} size="sm" />
                  </a>
                </th>
                <td><SplitBar riders={r.riders} short={r.short} max={max} /></td>
                <td className="r">{num(r.riders)}</td>
                <td className="r">{num(r.drivers)}</td>
                <td className="r">{r.short ? <b className="amber-text">{num(r.short)}</b> : 0}</td>
                <td>{r.busy_from !== null && r.busy_to !== null ? hourSpan(r.busy_from, r.busy_to) : ''}</td>
                <td className="r">{weekChange(r.riders, r.prev_riders, r.is_new)}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

/** Computer: the selected route, with the message ready to send. */
function Panel({ a, b }: { a: string; b: string }) {
  const q = useQuery('main')
  const load = useData(`route:${a}>${b}:${queryKey(q)}`, () => fetchRoute(a, b, q), 30)
  const today = q.start === todayStr()
  return (
    <aside className="side-panel" aria-label={`${a} to ${b}`}>
      <h2 className="panel-title"><RouteName a={a} b={b} size="xl" /></h2>
      <Part load={load} what="this route">
        {(r) => (
          <>
            <Card>
              <RouteNumbers r={r} today={today} />
              <DriverMessage key={`${r.a}>${r.b}`} route={r} today={today} />
            </Card>
            <Last14 r={r} period={q} />
            <RouteDrivers r={r} />
            <WhenLeaving r={r} />
            <Waiting r={r} />
            <GoodToKnow r={r} />
          </>
        )}
      </Part>
    </aside>
  )
}

function Cities() {
  const q = useQuery('main')
  const month = { ...q, ...resolveRange({ preset: '30d' }) }
  const load = useData(`sum:${queryKey(month)}`, () => fetchSummary(month))
  return (
    <Part load={load} what="cities">
      {(d) => (
        <>
          <Card title="Riders leave from" aside="30 days"><HBars color="rider" items={d.from.slice(0, 6).map((x) => ({ name: x.city, n: x.n }))} /></Card>
          <Card title="Riders go to" aside="30 days"><HBars color="rider" items={d.to.slice(0, 6).map((x) => ({ name: x.city, n: x.n }))} /></Card>
        </>
      )}
    </Part>
  )
}

export default function Routes({ route }: { route: Route }) {
  const q = useQuery('main')
  const desktop = useDesktop()
  const load = useRoutesData()
  const [sort, setSort] = useState<Sort>('short')
  const [all, setAll] = useState(false)
  const today = q.start === todayStr() && q.end === todayStr()
  const d = load.data
  const sorted = d ? sortRows(d.rows, sort) : []
  const shown = all ? sorted : sorted.slice(0, TOP)
  const rest = sorted.slice(TOP)
  const max = Math.max(1, ...shown.map((r) => r.riders))
  const sum = (k: 'riders' | 'drivers' | 'short') => rest.reduce((s, r) => s + r[k], 0)

  const [a, b] = route.screen === 'route' && route.args.length === 2 ? route.args : [sorted[0]?.a, sorted[0]?.b]
  const sub = load.failedAt ? "Couldn't update just now"
    : d ? `${plural(d.total_routes, 'route')}${today ? ' today' : ''} · ${plural(d.total_short, 'rider')} without a seat` : ' '

  const chips = (
    <div className="chips">
      {([['short', 'Most short'], ['riders', 'Most riders'], ['growing', 'Growing'], ['new', today ? 'New today' : 'New']] as [Sort, string][]).map(([k, label]) =>
        <Chip key={k} on={sort === k} onClick={() => { setSort(k); setAll(false) }}>{label}</Chip>)}
    </div>
  )
  const empty = <span className="quiet">{sort === 'new' ? 'No new routes in this range.' : sort === 'growing' ? 'No route is growing in this range.' : 'No routes in this range.'}</span>
  const more = rest.length > 0 && !all && (
    <span className="quiet">{plural(rest.length, 'smaller route')} · {plural(sum('riders'), 'rider')} · {plural(sum('drivers'), 'driver')} · {num(sum('short'))} short</span>
  )
  const toggle = sorted.length > TOP && (
    <Button variant="ghost" aria-expanded={all} onClick={() => setAll(!all)}>
      {all ? 'Show fewer' : `Show all ${num(sorted.length)} routes`}
    </Button>
  )
  const footnote = <span className="note left pad">A seat is counted as 3 per driver post unless the post gives a number.</span>

  return (
    <>
      <PageHeader title="Routes" sub={sub} />
      <main>
        {desktop ? (
          <div className="columns">
            <div className="col-wide col-table">
              <Part load={load} what="new routes">
                {() => (
                  <Card>
                    <div className="between wrap center">{chips}<Legend items={[['With a seat', 'rider'], ['Without', 'short']]} /></div>
                    {shown.length ? <Table rows={shown} max={max} selected={`${a}>${b}`} /> : empty}
                    {(more || toggle) && <div className="between center">{more || <span />}{toggle}</div>}
                  </Card>
                )}
              </Part>
              {footnote}
              <Cities />
            </div>
            {a && b && <Panel key={`${a}>${b}`} a={a} b={b} />}
          </div>
        ) : (
          <>
            {chips}
            <Part load={load} what="new routes">
              {() => (
                <Card>
                  {seatLegend}
                  {shown.length ? <RouteList rows={shown} max={max} period={q} /> : empty}
                  {more && <div className="rule-top">{more}</div>}
                  {toggle}
                </Card>
              )}
            </Part>
            {footnote}
          </>
        )}
      </main>
    </>
  )
}
