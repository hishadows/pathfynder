import StoppedNote from '../components/StoppedNote'
import { PageHeader } from '../components/Shell'
import { Button, Card, Legend, Part } from '../components/ui'
import { DailyChart, HBars, PairBars, RatioChart } from '../components/charts'
import { fetchSummary, PLATFORMS, type Summary } from '../lib/api'
import { queryKey, useQuery } from '../lib/store'
import { useData } from '../lib/useData'
import { useDesktop } from '../lib/hooks'
import { addDays, dayCount, daysBetween, hourSpan } from '../lib/time'
import { num, pctChange, ratio, signedPct } from '../lib/format'

const DOW = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']

type Row = [string, number, number | null]
function numberRows(t: Summary['totals'], b?: Summary['totals']): Row[] {
  const keys: [string, keyof Summary['totals']][] = [
    ['All requests', 'total'], ['Riders asking', 'riders'], ['Drivers offering', 'drivers'], ['Different riders', 'unique_riders'],
    ['Different drivers', 'unique_drivers'], ['Urgent (WhatsApp)', 'urgent'], ['Airport (WhatsApp)', 'airport'],
    ['Daily commute (WhatsApp)', 'daily'], ['Active groups', 'groups'], ['Driver trips', 'trips'], ['Web bookings', 'bookings'], ['Telegram joins', 'telegram'],
  ]
  return keys.map(([label, k]) => [label, t[k], b ? b[k] : null])
}

function download(rows: Row[], start: string, end: string) {
  const lines = [['Number', 'Now', 'Before', 'Change %'], ...rows.map(([l, n, b]) => [l, n, b ?? '', b === null ? '' : pctChange(n, b) ?? ''])]
  const url = URL.createObjectURL(new Blob([lines.map((l) => l.join(',')).join('\n') + '\n'], { type: 'text/csv' }))
  const a = document.createElement('a')
  a.href = url
  a.download = `pathy-hq-${start}-to-${end}.csv`
  a.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function EveryNumber({ rows, versus, start, end }: { rows: Row[]; versus: string; start: string; end: string }) {
  return (
    <>
      <Card title="Every number" aside={versus}>
        <table className="numbers">
          <thead><tr><th scope="col">Number</th><th scope="col">Now</th><th scope="col">Before</th><th scope="col">Change</th></tr></thead>
          <tbody>
            {rows.map(([label, n, b]) => {
              const c = b === null ? null : pctChange(n, b)
              const good = c !== null && c > 0
              return (
                <tr key={label}>
                  <th scope="row">{label}</th>
                  <td><b>{num(n)}</b></td>
                  <td className="quiet-cell">{b === null ? '—' : num(b)}</td>
                  <td className={c === null || c === 0 ? 'quiet-cell' : good ? 'delta good' : 'delta warn'}>{c === null ? '—' : signedPct(c)}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </Card>
      <Button variant="ghost" onClick={() => download(rows, start, end)}>Download these numbers</Button>
    </>
  )
}

export default function Trends() {
  const q = useQuery('trends')
  const desktop = useDesktop()
  const n = dayCount(q.start, q.end)
  const hasPrev = q.label !== 'All time'
  const prevQ = { ...q, start: addDays(q.start, -n), end: addDays(q.start, -1) }
  const load = useData(`sum:${queryKey(q)}`, () => fetchSummary(q))
  const prevLoad = useData(hasPrev ? `sum:${queryKey(prevQ)}` : null, () => fetchSummary(prevQ))
  const prev = hasPrev ? prevLoad.data : undefined
  const beforeName = n === 1 ? 'the day before' : `the ${n} days before`
  const nowName = q.label.startsWith('Last') || q.label === 'All time' || q.label === 'Today' ? q.label : 'These days'
  const sub = hasPrev ? `${q.label} against ${n === 1 ? 'the day before' : `the ${n} before`}` : q.label
  const span = q.label === 'All time' ? 'all time' : q.label.toLowerCase()

  const view = (d: Summary) => {
    const days = daysBetween(q.start, q.end)
    const byDay = new Map(d.daily.map((x) => [x.day, x]))
    const series = days.map((day) => byDay.get(day))
    const totals = series.map((x) => (x ? x.riders + x.drivers : 0))
    const prevBy = new Map(prev?.daily.map((x) => [x.day, x.riders + x.drivers]))
    const before = prev ? daysBetween(prevQ.start, prevQ.end).map((day) => prevBy.get(day) ?? 0) : []
    const change = prev ? pctChange(d.totals.total, prev.totals.total) : null

    const week = DOW.map((name, i) => {
      const w = d.weekday.find((x) => x.dow % 7 === (i + 1) % 7)
      const by = Math.max(w?.days ?? 0, 1)
      const riders = Math.round((w?.riders ?? 0) / by), drivers = Math.round((w?.drivers ?? 0) / by)
      return { name, riders, drivers, title: `${name.slice(0, 3)}: ${riders} riders, ${drivers} drivers` }
    })
    const lead = week.reduce((a, b) => (b.riders + b.drivers > a.riders + a.drivers ? b : a))

    const hours = Array.from({ length: 24 }, (_, h) => {
      const x = d.hourly.find((r) => r.h === h)
      const riders = Math.round((x?.riders ?? 0) / n), drivers = Math.round((x?.drivers ?? 0) / n)
      return { riders, drivers, raw: (x?.riders ?? 0) + (x?.drivers ?? 0), title: `${h % 12 || 12}${h < 12 ? 'AM' : 'PM'}: ${riders} riders, ${drivers} drivers` }
    })
    const peak = hours.reduce((best, x, h) => (x.raw > hours[best].raw ? h : best), 0)

    const perDay = (
      <Card title="Requests per day" aside={`${num(d.totals.total)}${change === null ? '' : ` · ${signedPct(change)}`}`}>
        <DailyChart start={q.start} now={totals} before={before}
          label={`Requests per day for ${span}${prev ? ` against ${beforeName}` : ''}: ${num(d.totals.total)} requests`} />
        <div className="legend">
          <span><i style={{ background: 'var(--link)' }} />{nowName}</span>
          {prev && <span><i style={{ background: 'var(--muted-line)' }} />{beforeName[0].toUpperCase() + beforeName.slice(1)}</span>}
        </div>
      </Card>
    )
    const perDriver = (
      <Card title="Riders for every driver" aside={span}>
        <div className="inline">
          <b className="huge">{ratio(d.totals.riders, d.totals.drivers) ?? '—'}</b>
          {prev && ratio(prev.totals.riders, prev.totals.drivers) && <span className="quiet">was {ratio(prev.totals.riders, prev.totals.drivers)} {beforeName}</span>}
        </div>
        <RatioChart values={series.map((x) => (x && x.drivers ? x.riders / x.drivers : null))} />
        <span className="note left">Dashed line: 3 riders per driver. Above it, seats run out.</span>
      </Card>
    )
    const legend = <Legend items={[['Riders', 'rider'], ['Drivers', 'driver']]} />
    const skipped = (!q.platforms.length || q.platforms.includes('poparide')) && <span className="quiet">without Poparide</span>
    const weekday = (
      <Card title="Average by weekday" aside={lead.riders + lead.drivers ? `${lead.name} leads with ${num(lead.riders + lead.drivers)}` : undefined}>
        <PairBars height={120} items={week} ticks={DOW.map((x) => x.slice(0, 3))}
          label={`Average requests by weekday: ${week.map((w) => `${w.name} ${w.riders + w.drivers}`).join(', ')}`} />
        {legend}
        {skipped}
      </Card>
    )
    const hourly = (
      <Card title="Average by hour" aside={hours[peak].raw ? `Peak ${hourSpan(peak, peak + 1)}` : undefined}>
        <PairBars height={120} items={hours} ticks={['12AM', '6AM', '12PM', '6PM']}
          label={`Average requests by hour, peak ${hourSpan(peak, peak + 1)}`} />
        {legend}
        {skipped}
      </Card>
    )
    const all = d.by_platform.reduce((s, p) => s + p.total, 0)
    const sources = (
      <Card title="Requests by source" aside="each on its own scale">
        {PLATFORMS.filter((p) => !q.platforms.length || q.platforms.includes(p.key)).map((p) => {
          const total = d.by_platform.find((x) => x.platform === p.key)?.total ?? 0
          const values = series.map((x) => x?.[p.key] ?? 0)
          const max = Math.max(...values, 1)
          return (
            <div className="source-chart" key={p.key}>
              <div>
                <span className="quiet">{p.label}</span><b>{num(total)}</b>
                <span className="quiet">{all ? Math.round((total / all) * 100) : 0}% of all</span>
              </div>
              <div className={values.length > 45 ? 'mini dense' : 'mini'} role="img" aria-label={`${p.label}: ${num(total)} requests`}>
                {values.map((v, i) => <span key={i} style={{ height: `${(v / max) * 100}%` }} />)}
              </div>
            </div>
          )
        })}
      </Card>
    )
    const from = <Card title="Riders leave from" aside={span}><HBars color="rider" items={d.from.slice(0, 6).map((x) => ({ name: x.city, n: x.n }))} /></Card>
    const to = <Card title="Riders go to" aside={span}><HBars color="rider" items={d.to.slice(0, 6).map((x) => ({ name: x.city, n: x.n }))} /></Card>
    const groups = <Card title="Busiest groups" aside={`${num(d.totals.groups)} active`}><HBars color="link" items={d.groups.slice(0, 5)} /></Card>
    const numbers = <EveryNumber rows={numberRows(d.totals, prev?.totals)} versus={prev ? `vs ${beforeName}` : ''} start={q.start} end={q.end} />

    const note = <StoppedNote daily={d.daily} start={q.start} end={q.end} platforms={q.platforms} />
    if (!desktop) return <>{note}{perDay}{perDriver}{weekday}{hourly}{sources}{from}{to}{groups}{numbers}</>
    return (
      <>
        {note}
        <div className="columns"><div className="col-wide">{perDay}</div><div className="col-side">{perDriver}</div></div>
        <div className="three-cards">{weekday}{hourly}{sources}</div>
        <div className="columns">
          <div className="col-half wide">{numbers}{groups}</div>
          <div className="col-half">{from}{to}</div>
        </div>
      </>
    )
  }

  return (
    <>
      <PageHeader title="Trends" sub={sub} scope="trends" />
      <main><Part load={load} what="trends">{view}</Part></main>
    </>
  )
}
