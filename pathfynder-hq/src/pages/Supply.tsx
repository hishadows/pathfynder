import { useMemo } from 'react'
import type { HqData } from '../lib/useHqData'
import { fillDays } from '../lib/time'
import { DAILY_ZERO } from '../lib/api'
import { Async, BarList, Card, DataList, Delta, Kpi, Legend, n0, ratio, shortCity } from '../components/ui'
import { PaxDriverLines } from '../components/charts'

const lbl = (s: string | null) =>
  s ? s.replace(/, Ontario, Canada/g, '').replace(/, ON, Canada/g, '').replace(/, Canada/g, '') : '—'

function fmtClock(t: string | null) {
  if (!t) return '—'
  const [h, m] = t.split(':').map((x) => parseInt(x, 10))
  if (Number.isNaN(h) || Number.isNaN(m)) return t
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h >= 12 ? 'PM' : 'AM'}`
}

const statusCls = (s: string) =>
  s === 'open' || s === 'picked_up' ? 'bg-green/10 text-green'
    : s === 'started' || s === 'confirmed' ? 'bg-accent/10 text-accent'
      : 'bg-surface2 text-txt-muted'

export default function Supply({ d }: { d: HqData }) {
  const { ins, insPrev, dash, isAll, range } = d
  const ip = insPrev.data
  const daily = useMemo(
    () => (ins.data ? fillDays(range.start, range.end, ins.data.daily, DAILY_ZERO) : []),
    [ins.data, range.start, range.end],
  )

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card title="Passengers vs drivers" className="md:col-span-2"
          right={<Legend items={[{ label: 'Passengers', color: 'rgb(var(--c-purple))' }, { label: 'Drivers', color: 'rgb(var(--c-green))' }]} />}>
          <Async src={ins} h="h-[220px]">{() => <PaxDriverLines data={daily} />}</Async>
        </Card>

        <div className="grid grid-cols-2 md:grid-cols-1 gap-3 content-start">
          <Async src={ins} boxed h="h-[68px]">
            {(s) => {
              const r = ratio(s.totals.passengers, s.totals.drivers)
              const pr = ip ? ratio(ip.totals.passengers, ip.totals.drivers) : null
              return <Kpi label="Passengers per driver" value={r == null ? '—' : r.toFixed(1)} delta={!isAll ? <Delta cur={r} prev={pr} /> : null} />
            }}
          </Async>
          <Async src={ins} boxed h="h-[68px]">
            {(s) => <Kpi label="Unique drivers" tone="bg-green" value={n0(s.totals.unique_drivers)} delta={!isAll ? <Delta cur={s.totals.unique_drivers} prev={ip?.totals.unique_drivers} /> : null} />}
          </Async>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card title="Driver trips" right={dash.data ? `${dash.data.rides.length} in period` : undefined}>
          <Async src={dash} h="h-[200px]">
            {(x) => (
              <DataList rows={x.rides} empty="No driver trips in this period" cols={[
                { h: 'Driver', cell: (r) => r.driver_name || 'Driver' },
                { h: 'Status', cell: (r) => <span className={`pill ${statusCls(r.ride_status || 'open')}`}>{r.ride_status || 'open'}</span> },
                { h: 'Route', cell: (r) => <>{shortCity(lbl(r.pickup_label))} → {shortCity(lbl(r.dropoff_label))}</> },
                { h: 'Time', cell: (r) => fmtClock(r.departure_time) },
                { h: 'Date', cell: (r) => r.dates || '—' },
                { h: 'Seats', cell: (r) => r.available_seats ?? '—' },
              ]} />
            )}
          </Async>
        </Card>

        <Card title="Busiest groups" right="posts">
          <Async src={ins} h="h-[200px]">{(x) => <BarList color="accent" rows={x.top_groups.map((g) => ({ label: g.group_name, value: g.n }))} />}</Async>
        </Card>
      </div>
    </div>
  )
}
