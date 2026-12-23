import { useState } from 'react'
import { PageHeader } from '../components/Shell'
import { PersonNumbers, Pattern, personSub, Posts } from '../components/PersonDetail'
import WaButton from '../components/WaButton'
import { Avatar, Button, Card, Chip, Legend, Part, RouteName, Tag, type Tone } from '../components/ui'
import { fetchLists, fetchPeople, fetchPerson, type Lists, type PersonRow, type Role } from '../lib/api'
import { queryKey, useQuery } from '../lib/store'
import { useData } from '../lib/useData'
import { go, personHref, type Route } from '../lib/route'
import { useDesktop } from '../lib/hooks'
import { dayOfTs, fmtAgo, fmtDayLong, fmtSeen, fmtTime, relDay, todayStr, fmtClockTime } from '../lib/time'
import { num, plural } from '../lib/format'

type TabKey = 'posters' | 'trips' | 'bookings' | 'telegram'
type ListKey = Exclude<TabKey, 'posters'>
type Filter = 'all' | 'rider' | 'driver' | 'quiet'
const TABS: [TabKey, string, string, string][] = [
  ['posters', 'Posters', '#people', 'Who posts most · WhatsApp'],
  ['trips', 'Trips', '#people/trips', 'Trips drivers created with Pathfynder'],
  ['bookings', 'Bookings', '#people/bookings', 'Seats booked on pathfynder.ca'],
  ['telegram', 'Telegram', '#people/telegram', 'People who joined through Telegram'],
]
const LIST_TITLE: Record<ListKey, string> = { trips: 'Driver trips', bookings: 'Web bookings', telegram: 'Telegram joins' }

const toneOf = (p: { asked: number; offered: number }) => (p.offered >= p.asked ? 'green' : 'blue')
const usualRoute = (p: PersonRow) => (p.a || p.b ? `${p.a ?? 'Unknown'} → ${p.b ?? 'Unknown'}` : '')

function AskedOffered({ p, max }: { p: PersonRow; max: number }) {
  return (
    <span className="asked" style={{ width: `${(p.posts / max) * 100}%` }} role="img" aria-label={`${p.asked} asked, ${p.offered} offered`}>
      {p.asked > 0 && <span style={{ flexGrow: p.asked, background: 'var(--rider)' }} />}
      {p.offered > 0 && <span style={{ flexGrow: p.offered, background: 'var(--driver)' }} />}
    </span>
  )
}

function statusTone(status: string, list: ListKey): Tone {
  const s = status.toLowerCase()
  if (/pend|wait/.test(s)) return 'amber'
  if (/cancel|done|complete|expired|reject|declin/.test(s)) return 'grey'
  if (/start/.test(s) || (list === 'bookings' && /pick/.test(s))) return 'blue'
  return 'green'
}
const statusTag = (status: string | null, list: ListKey) =>
  status ? <Tag tone={statusTone(status, list)}>{status[0].toUpperCase() + status.slice(1).replace(/_/g, ' ')}</Tag> : null

const when = (ts: string) => (dayOfTs(ts) === todayStr() ? fmtTime(ts) : fmtDayLong(dayOfTs(ts)))

function ListCard({ list, data, label }: { list: ListKey; data: Lists; label: string }) {
  const [all, setAll] = useState(false)
  const items = data[list]
  const shown = all ? items : items.slice(0, list === 'telegram' ? 8 : 6)
  const count = `${items.length >= 100 ? '100+' : num(items.length)} ${label}${shown.length < items.length ? `, latest ${shown.length}` : ''}`
  return (
    <Card title={LIST_TITLE[list]} aside={count}>
      {!items.length && <span className="quiet">None in this range.</span>}
      <div className="rows">
        {list === 'trips' && (shown as Lists['trips']).map((t, i) => (
          <div className="row stack" key={i}>
            <span className="between center"><RouteName a={t.a} b={t.b} />{statusTag(t.status, list)}</span>
            <span className="quiet">
              {[t.name ?? 'Unknown', [t.date ? (/^\d{4}-/.test(t.date) ? (relDay(t.date.slice(0, 10)) === 'Today' ? 'Today' : fmtDayLong(t.date.slice(0, 10))) : t.date) : '', fmtClockTime(t.time)].filter(Boolean).join(', '),
                t.seats !== null ? plural(t.seats, 'seat') : ''].filter(Boolean).join(' · ')}
            </span>
          </div>
        ))}
        {list === 'bookings' && (shown as Lists['bookings']).map((b, i) => (
          <div className="row stack" key={i}>
            <span className="between center"><RouteName a={b.a} b={b.b} />{statusTag(b.status, list)}</span>
            <span className="quiet">{b.name ?? 'Unknown'} · booked {when(b.created_at)}</span>
          </div>
        ))}
        {list === 'telegram' && (shown as Lists['telegram']).map((u, i) => (
          <div className="row person-row center" key={i}>
            <Avatar name={u.name} tone="blue" />
            <span className="row-main">
              <span className="row-title">{u.name ?? 'Unknown'}</span>
              <span className="quiet">{u.username ? `@${u.username.replace(/^@/, '')}` : 'No username'} · joined {fmtAgo(u.created_at)}</span>
            </span>
            {u.linked ? <Tag tone="green">Linked</Tag> : <Tag tone="grey">Not linked</Tag>}
          </div>
        ))}
      </div>
      {items.length > shown.length && <Button variant="ghost" onClick={() => setAll(true)}>Show all {num(items.length)}</Button>}
    </Card>
  )
}

/** Computer: the selected person beside the table. */
function Panel({ refId }: { refId: string }) {
  const load = useData(`person:${refId}`, () => fetchPerson(refId))
  return (
    <aside className="side-panel wide" aria-label="Person">
      <Part load={load} what="this person">
        {(p) => (
          <Card>
            <div className="inline">
              <Avatar name={p.name} tone={p.role === 'driver' ? 'green' : 'blue'} />
              <div><h2 className="person-name">{p.name ?? 'Unknown'}</h2><span className="quiet">{personSub(p)}</span></div>
            </div>
            <PersonNumbers p={p} short />
            <Pattern p={p} />
            {p.has_wa && <WaButton refId={p.ref} />}
            <div className="card-head"><h2>Posts</h2><span className="quiet">newest first</span></div>
            <Posts p={p} />
          </Card>
        )}
      </Part>
    </aside>
  )
}

export default function People({ route }: { route: Route }) {
  const q = useQuery('people')
  const desktop = useDesktop()
  const [filter, setFilter] = useState<Filter>('all')
  const role: Role | null = filter === 'rider' || filter === 'driver' ? filter : null
  const tab: TabKey = TABS.find(([k]) => k === route.args[0])?.[0] ?? 'posters'
  const people = useData(`people:${queryKey(q)}:${filter}`, () => fetchPeople(q, role, filter === 'quiet'))
  const lists = useData(`lists:${q.start}:${q.end}`, () => fetchLists(q.start, q.end))
  const label = q.start === todayStr() ? 'today' : q.label.toLowerCase()
  const counted = label.startsWith('last ') ? `in the ${label}` : label

  const chips = (
    <div className="chips">
      {([['all', 'Everyone'], ['rider', 'Riders'], ['driver', 'Drivers'], ['quiet', 'Gone quiet']] as [Filter, string][]).map(([k, l]) =>
        <Chip key={k} on={filter === k} onClick={() => setFilter(k)}>{l}</Chip>)}
    </div>
  )
  const none = <span className="quiet">{filter === 'quiet' ? 'Nobody who posts often has gone quiet.' : 'No posters in this range.'}</span>
  const max = Math.max(1, ...(people.data?.rows.map((p) => p.posts) ?? []))
  const selected = route.screen === 'person' ? route.args[0] : people.data?.rows[0]?.ref

  return (
    <>
      <PageHeader title="People" scope="people" sources={desktop}
        sub={desktop ? 'Posters, trips, bookings and Telegram joins' : TABS.find(([k]) => k === tab)![3]} />
      <main>
        {desktop ? (
          <>
            <div className="columns">
              <div className="col-wide col-table">
                <Card title="Who posts most" aside={`WhatsApp · ${filter === 'quiet' ? 'no post in 7 days' : label}`}>
                  <div className="between wrap center">{chips}<Legend items={[['Asked', 'rider'], ['Offered', 'driver']]} /></div>
                  <Part load={people} what="people">
                    {(d) => d.rows.length ? (
                      <div className="table-scroll">
                        <table className="grid-table people-table">
                          <thead><tr><th scope="col">Name</th><th scope="col" className="r">Posts</th><th scope="col">Asked and offered</th><th scope="col">Usual route</th><th scope="col" className="r">Last seen</th></tr></thead>
                          <tbody>
                            {d.rows.map((p) => (
                              <tr key={p.ref} className={p.ref === selected ? 'selected' : ''} onClick={() => go(personHref(p.ref))}>
                                <th scope="row">
                                  <a className="inline" href={personHref(p.ref)} aria-current={p.ref === selected ? 'true' : undefined} onClick={(e) => e.stopPropagation()}>
                                    <Avatar name={p.name} tone={toneOf(p)} /><b>{p.name ?? 'Unknown'}</b>
                                  </a>
                                </th>
                                <td className="r"><b>{num(p.posts)}</b></td>
                                <td><AskedOffered p={p} max={max} /></td>
                                <td>{usualRoute(p)}</td>
                                <td className="r">{fmtSeen(p.last_ts)}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    ) : none}
                  </Part>
                </Card>
              </div>
              {selected && <Panel key={selected} refId={selected} />}
            </div>
            <Part load={lists} what="trips and bookings">
              {(d) => <div className="three-cards">{(['trips', 'bookings', 'telegram'] as ListKey[]).map((k) => <ListCard key={k} list={k} data={d} label={counted} />)}</div>}
            </Part>
          </>
        ) : (
          <>
            <nav className="segmented tabs" aria-label="People lists">
              {TABS.map(([k, l, to]) => <a key={k} href={to} aria-current={tab === k ? 'page' : undefined}>{l}</a>)}
            </nav>
            {tab === 'posters' ? (
              <>
                {chips}
                <Part load={people} what="people">
                  {(d) => (
                    <Card>
                      <Legend items={[['Asked for a ride', 'rider'], ['Offered a ride', 'driver']]} />
                      <div className="rows">
                        {d.rows.map((p) => (
                          <a className="row person-row" key={p.ref} href={personHref(p.ref)}>
                            <Avatar name={p.name} tone={toneOf(p)} />
                            <span className="row-main loose">
                              <span className="between row-title"><span>{p.name ?? 'Unknown'}</span><span>{plural(p.posts, 'post')}</span></span>
                              <AskedOffered p={p} max={max} />
                              <span className="quiet">{[usualRoute(p), `seen ${fmtSeen(p.last_ts)}`].filter(Boolean).join(' · ')}</span>
                            </span>
                          </a>
                        ))}
                      </div>
                      {!d.rows.length && none}
                    </Card>
                  )}
                </Part>
              </>
            ) : (
              <Part load={lists} what="this list">{(d) => <ListCard key={tab} list={tab} data={d} label={counted} />}</Part>
            )}
          </>
        )}
      </main>
    </>
  )
}
