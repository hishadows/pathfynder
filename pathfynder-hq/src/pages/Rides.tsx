import { useEffect, useRef, useState } from 'react'
import { PageHeader } from '../components/Shell'
import Icon from '../components/Icon'
import RideDetail, { fmtPrice } from '../components/RideDetail'
import { Card, Chip, Empty, Part, RoleTag, RouteName, Tag, Button } from '../components/ui'
import { fetchFeed, platformLabel, type Feed, type FeedRow, type Only } from '../lib/api'
import { NO_FILTERS, queryKey, useQuery, useStore } from '../lib/store'
import { useData } from '../lib/useData'
import { useNowData } from '../lib/needs'
import { go, rideHref, type Route } from '../lib/route'
import { useDesktop, useOnline } from '../lib/hooks'
import { dayOfTs, fmtDay, fmtDuration, fmtRideWhen, fmtTime, fmtTimeSec, hourOfTs, hourSpan, todayStr } from '../lib/time'
import { num, plural } from '../lib/format'

const PAGE = 30
const ONLY_LABEL: Record<Only, string> = { noseat: 'No seat', urgent: 'Urgent', airport: 'Airport', daily: 'Daily', nolocation: 'No location' }
const WA_ONLY: Only[] = ['urgent', 'airport', 'daily']

/**
 * The list the person sees. New rides flash green for 4 s; while they are scrolled down the list
 * holds still and the new ones wait behind a button.
 */
function useLiveList(data: Feed | undefined, signature: string) {
  const [shown, setShown] = useState<Feed>()
  const [fresh, setFresh] = useState<string[]>([])
  const [waiting, setWaiting] = useState(0)
  const seen = useRef<{ signature: string; refs: Set<string>; newest: string }>({ signature: '', refs: new Set(), newest: '' })
  const latest = useRef(data)
  latest.current = data

  const take = (feed: Feed) => {
    const prev = seen.current
    const added = prev.signature === signature ? feed.rows.filter((r) => !prev.refs.has(r.ref) && r.ts >= prev.newest).map((r) => r.ref) : []
    seen.current = { signature, refs: new Set(feed.rows.map((r) => r.ref)), newest: feed.rows[0]?.ts ?? '' }
    setShown(feed)
    setWaiting(0)
    if (added.length) setFresh(added)
  }

  useEffect(() => {
    if (!data) { if (seen.current.signature !== signature) { setShown(undefined); setWaiting(0) } return }
    const prev = seen.current
    const added = prev.signature === signature ? data.rows.filter((r) => !prev.refs.has(r.ref) && r.ts >= prev.newest).length : 0
    if (added && window.scrollY > 200) setWaiting(added)
    else take(data)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, signature])

  useEffect(() => {
    if (!fresh.length) return
    const t = window.setTimeout(() => setFresh([]), 4000)
    return () => window.clearTimeout(t)
  }, [fresh])

  return { feed: shown, fresh, waiting, showNew: () => { if (latest.current) { take(latest.current); window.scrollTo({ top: 0 }) } } }
}

const tagsOf = (r: FeedRow) => (
  <>
    {r.urgent && <Tag tone="amber">Urgent</Tag>}
    {r.daily && <Tag tone="amber">Daily</Tag>}
    {r.airport && <Tag tone="amber">Airport</Tag>}
    {r.nolocation && <Tag tone="amber">No location</Tag>}
  </>
)
const extras = (r: FeedRow) =>
  r.platform === 'whatsapp' ? [r.group] : [r.seats ? plural(r.seats, 'seat') : null, r.price ? fmtPrice(r.price) : null]
const gap = (rows: FeedRow[], i: number) => (rows[i + 1] ? fmtDuration(Date.parse(rows[i].ts) - Date.parse(rows[i + 1].ts)) : '')

function Cards({ rows, fresh, hourCount }: { rows: FeedRow[]; fresh: string[]; hourCount: (r: FeedRow) => string }) {
  let last = ''
  return (
    <>
      {rows.map((r, i) => {
        const h = hourOfTs(r.ts)
        const group = `${dayOfTs(r.ts)} ${h}`
        const head = group !== last
        last = group
        const isNew = fresh.includes(r.ref)
        return (
          <div key={r.ref} className="ride-item">
            {head && (
              <div className="hour-head">
                <span>{dayOfTs(r.ts) === todayStr() ? '' : `${fmtDay(dayOfTs(r.ts))} · `}{hourSpan(h, h + 1)}</span>
                <span>{hourCount(r)}</span>
              </div>
            )}
            <a className={`ride-card ${isNew ? 'fresh' : ''}`} href={rideHref(r.ref)}>
              <span className="inline wrap">
                <span className="time big">{fmtTimeSec(r.ts)}</span>
                <RoleTag role={r.role} />
                {tagsOf(r)}
                <span className="quiet push">{isNew ? 'Just in' : gap(rows, i) && `${gap(rows, i)} gap`}</span>
              </span>
              <RouteName a={r.a} b={r.b} />
              <span className="quiet">
                {fmtRideWhen(r.ride_date, r.ride_time) && <>Leaves {fmtRideWhen(r.ride_date, r.ride_time)}<br /></>}
                {[r.name ?? 'Unknown', platformLabel(r.platform), ...extras(r)].filter(Boolean).join(' · ')}
              </span>
            </a>
          </div>
        )
      })}
    </>
  )
}

function Table({ rows, fresh, selected }: { rows: FeedRow[]; fresh: string[]; selected?: string }) {
  return (
    <div className="table-scroll">
      <table className="grid-table rides-table">
        <thead><tr><th scope="col">Posted</th><th scope="col">Who</th><th scope="col">Route</th><th scope="col">Leaves</th><th scope="col">Name and group</th></tr></thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={r.ref} className={`${r.ref === selected ? 'selected' : ''} ${fresh.includes(r.ref) ? 'fresh' : ''}`} onClick={() => go(rideHref(r.ref))}>
              <th scope="row">
                <a href={rideHref(r.ref)} aria-current={r.ref === selected ? 'true' : undefined} onClick={(e) => e.stopPropagation()}>
                  <b>{dayOfTs(r.ts) === todayStr() ? fmtTimeSec(r.ts) : `${fmtDay(dayOfTs(r.ts))}, ${fmtTime(r.ts)}`}</b>
                </a>
                <span className="quiet">{fresh.includes(r.ref) ? 'Just in' : gap(rows, i)}</span>
              </th>
              <td><RoleTag role={r.role} /></td>
              <td><RouteName a={r.a} b={r.b} size="sm" /><span className="inline wrap">{tagsOf(r)}</span></td>
              <td>{fmtRideWhen(r.ride_date, r.ride_time)}</td>
              <td><b>{r.name ?? 'Unknown'}</b> · {platformLabel(r.platform)}<span className="quiet">{extras(r).filter(Boolean).join(' · ')}</span></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export default function Rides({ route }: { route: Route }) {
  const q = useQuery('main')
  const { filters, setFilters, rideSearch, setRideSearch, platforms, setPlatforms } = useStore()
  const desktop = useDesktop()
  const online = useOnline()
  const [term, setTerm] = useState(rideSearch.trim())
  const [pages, setPages] = useState(1)
  useEffect(() => {
    const t = window.setTimeout(() => setTerm(rideSearch.trim()), 300)
    return () => window.clearTimeout(t)
  }, [rideSearch])

  const signature = `${queryKey(q)}:${JSON.stringify(filters)}:${term}`
  useEffect(() => setPages(1), [signature])
  const load = useData(`feed:${signature}:${pages}`, () => fetchFeed(q, { ...filters, search: term, limit: pages * PAGE }), 15)
  const { feed, fresh, waiting, showNew } = useLiveList(load.data, signature)
  const now = useNowData(todayStr()).data

  const narrowed = !!(filters.role || filters.only.length || filters.leaves)
  const hourCount = (r: FeedRow) => {
    if (narrowed || term || dayOfTs(r.ts) !== todayStr() || !now) return ''
    const h = hourOfTs(r.ts)
    const row = now.hours[h]
    return row ? `${num(row.riders + row.drivers)}${h === Math.floor(now.now_sec / 3600) ? ' so far' : ''}` : ''
  }

  const today = q.start === todayStr() && q.end === todayStr()
  const live = q.end === todayStr()
  const chosen = [
    q.label,
    filters.role === 'rider' ? 'Riders' : filters.role === 'driver' ? 'Drivers' : '',
    ...filters.only.map((o) => ONLY_LABEL[o]),
    filters.leaves ? `Leaves ${filters.leaves === 'weekend' ? 'this weekend' : filters.leaves}` : '',
    ...platforms.map(platformLabel),
  ].filter(Boolean)
  const isEmpty = feed?.total === 0 && (narrowed || platforms.length > 0) && !term
  const sub = !online ? `Paused${feed ? ` · ${num(feed.total)} ${today ? 'today ' : ''}at ${fmtTime(load.at ?? Date.now())}` : ''}`
    : isEmpty ? chosen.join(' · ')
    : feed ? `${live ? 'Live · ' : ''}${num(feed.total)}${today ? ' today' : ''}, newest first` : ' '

  const toggle = (o: Only) => setFilters({ ...filters, only: filters.only.includes(o) ? filters.only.filter((x) => x !== o) : [...filters.only, o] })
  const c = feed?.counts
  const n = (v: number | undefined) => (v === undefined ? '' : ` ${num(v)}`)

  const controls = (
    <>
      <label className={`field ${desktop ? 'soft' : ''}`}>
        <Icon name="search" size={18} />
        <input type="search" aria-label="City, name, group or words in a post" placeholder="City, name, group or words in a post"
          value={rideSearch} onChange={(e) => setRideSearch(e.target.value)} />
      </label>
      <div className="chips">
        <Chip on={!filters.role && !filters.only.length} onClick={() => setFilters({ ...filters, role: null, only: [] })}>All{n(c?.all)}</Chip>
        <Chip on={filters.role === 'rider'} onClick={() => setFilters({ ...filters, role: filters.role === 'rider' ? null : 'rider' })}>Riders{n(c?.rider)}</Chip>
        <Chip on={filters.role === 'driver'} onClick={() => setFilters({ ...filters, role: filters.role === 'driver' ? null : 'driver' })}>Drivers{n(c?.driver)}</Chip>
        <Chip on={filters.only.includes('noseat')} onClick={() => toggle('noseat')}>No seat{n(c?.noseat)}</Chip>
        <Chip on={filters.only.includes('urgent')} onClick={() => toggle('urgent')}>Urgent{n(c?.urgent)}</Chip>
        {filters.only.includes('airport') && <Chip on onClick={() => toggle('airport')}>Airport{n(c?.airport)}</Chip>}
        {filters.only.includes('daily') && <Chip on onClick={() => toggle('daily')}>Daily{n(c?.daily)}</Chip>}
        <Chip on={filters.only.includes('nolocation')} onClick={() => toggle('nolocation')}>No location{n(c?.nolocation)}</Chip>
        {filters.leaves && <Chip on onClick={() => setFilters({ ...filters, leaves: null })}>Leaves {filters.leaves === 'weekend' ? 'this weekend' : filters.leaves}</Chip>}
      </div>
    </>
  )

  // Explain the usual reason for an empty list: flags that only WhatsApp posts carry.
  const flag = filters.only.find((o) => WA_ONLY.includes(o))
  const waOnly = flag && platforms.length > 0 && !platforms.includes('whatsapp')
  const emptyState = (
    <>
      <div className="chips">
        {filters.role && <Chip on onClick={() => setFilters({ ...filters, role: null })}>{filters.role === 'rider' ? 'Riders' : 'Drivers'}</Chip>}
        {filters.only.map((o) => <Chip key={o} on onClick={() => toggle(o)}>{ONLY_LABEL[o]}</Chip>)}
        {filters.leaves && <Chip on onClick={() => setFilters({ ...filters, leaves: null })}>Leaves {filters.leaves}</Chip>}
        {platforms.map((p) => <Chip key={p} on onClick={() => setPlatforms(platforms.filter((x) => x !== p))}>{platformLabel(p)}</Chip>)}
      </div>
      <Empty icon="search" title="No rides match these filters"
        text={waOnly ? `${ONLY_LABEL[flag]} is only marked on WhatsApp posts, so ${platforms.map(platformLabel).join(' and ')} shows none.` : 'Try a wider date or fewer filters.'}>
        <Button onClick={() => { if (waOnly) toggle(flag); else { setFilters(NO_FILTERS); setPlatforms([]) } }}>
          {waOnly ? `Clear ${ONLY_LABEL[flag]}` : 'Clear filters'}
        </Button>
      </Empty>
    </>
  )

  const selected = route.screen === 'ride' ? route.args[0] : feed?.rows[0]?.ref
  const newButton = waiting > 0 && <button type="button" className="new-pill" onClick={showNew}>{num(waiting)} new</button>
  const more = feed && feed.total > feed.rows.length && (
    <Button variant="ghost" onClick={() => setPages(pages + 1)}>Show {Math.min(PAGE, feed.total - feed.rows.length)} more</Button>
  )
  const view = { ...load, data: feed }
  const none = <span className="quiet pad">{term ? `No rides match “${term}”.` : 'No rides in this range yet.'}</span>

  return (
    <>
      <PageHeader title="Rides" sub={sub} />
      <main>
        {newButton}
        {isEmpty ? emptyState : desktop ? (
          <div className="columns">
            <div className="col-wide col-table">
              <Card>
                {controls}
                <Part load={view} what="new rides">
                  {(f) => (f.rows.length ? <><Table rows={f.rows} fresh={fresh} selected={selected} />{more}</> : none)}
                </Part>
              </Card>
            </div>
            {selected && (
              <aside className="side-panel wide" aria-label="Ride">
                <Card title="Ride"><RideDetail key={selected} refId={selected} /></Card>
              </aside>
            )}
          </div>
        ) : (
          <>
            {controls}
            <Part load={view} what="new rides">
              {(f) => (f.rows.length ? <><Cards rows={f.rows} fresh={fresh} hourCount={hourCount} />{more}</> : none)}
            </Part>
          </>
        )}
      </main>
    </>
  )
}
