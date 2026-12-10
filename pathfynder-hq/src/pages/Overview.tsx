import { useMemo } from 'react'
import type { HqData } from '../lib/useHqData'
import { fillDays } from '../lib/time'
import { Async, Card, Delta, Kpi, Legend, n0, ratio } from '../components/ui'
import { CompareArea, type Pt } from '../components/charts'

export default function Overview({ d }: { d: HqData }) {
  const { stats, statsPrev, ins, insPrev, isAll, range, prev } = d
  const sp = statsPrev.data, ip = insPrev.data

  const series: Pt[] = useMemo(() => {
    if (!ins.data) return []
    const cur = fillDays(range.start, range.end, ins.data.daily, { passengers: 0, drivers: 0, unique_senders: 0 })
    const pv = prev && ip ? fillDays(prev.start, prev.end, ip.daily, { passengers: 0, drivers: 0, unique_senders: 0 }) : []
    return cur.map((c, i) => ({
      i, day: c.day, cur: c.passengers + c.drivers,
      prevDay: pv[i]?.day, prev: pv[i] ? pv[i].passengers + pv[i].drivers : null,
    }))
  }, [ins.data, ip, range.start, range.end, prev])

  const showPrev = !isAll && !!ip

  const dl = (c: number, p: number | null | undefined) => (!isAll ? <Delta cur={c} prev={p} /> : null)

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
        <Async src={stats} boxed h="h-[68px]">{(s) => <Kpi label="Messages" value={n0(s.total)} delta={dl(s.total, sp?.total)} />}</Async>
        <Async src={stats} boxed h="h-[68px]">{(s) => <Kpi label="Passengers" tone="bg-purple" value={n0(s.passengers)} delta={dl(s.passengers, sp?.passengers)} />}</Async>
        <Async src={stats} boxed h="h-[68px]">{(s) => <Kpi label="Drivers" tone="bg-green" value={n0(s.drivers)} delta={dl(s.drivers, sp?.drivers)} />}</Async>
        <Async src={ins} boxed h="h-[68px]">{(s) => <Kpi label="Unique passengers" tone="bg-purple" value={n0(s.totals.unique_passengers)} delta={dl(s.totals.unique_passengers, ip?.totals.unique_passengers)} />}</Async>
        <Async src={ins} boxed h="h-[68px]">{(s) => <Kpi label="Urgent" value={n0(s.totals.urgent)} delta={dl(s.totals.urgent, ip?.totals.urgent)} />}</Async>
        <Async src={ins} boxed h="h-[68px]">{(s) => <Kpi label="Active groups" value={n0(s.totals.groups)} delta={dl(s.totals.groups, ip?.totals.groups)} />}</Async>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card title="Messages per day" className="md:col-span-2"
          right={<Legend items={[{ label: 'This period', color: 'rgb(var(--c-accent))' }, ...(showPrev ? [{ label: 'Previous', color: 'rgb(var(--c-txt-muted))', dashed: true }] : [])]} />}>
          <Async src={ins} h="h-[220px]">{() => <CompareArea data={series} showPrev={showPrev} />}</Async>
        </Card>

        <Card title="Supply gap">
          <Async src={ins} h="h-[120px]">
            {(s) => {
              const r = ratio(s.totals.passengers, s.totals.drivers)
              const pr = ip ? ratio(ip.totals.passengers, ip.totals.drivers) : null
              return (
                <div className="flex flex-col gap-3">
                  <div className="flex items-end gap-3">
                    <div className="num text-[34px]">{r == null ? '—' : r.toFixed(1)}</div>
                    <div className="text-[13px] text-txt-muted pb-0.5">passengers per driver</div>
                    {!isAll && <Delta cur={r} prev={pr} className="ml-auto pb-1" />}
                  </div>
                  <p className="text-[13px] text-txt-dim leading-relaxed">
                    {r == null ? 'No driver posts in this period.' : (
                      <>For every driver post there {r >= 1.5 ? 'are' : 'is'} <b className="text-txt">{r.toFixed(1)}</b> passenger requests
                        {pr != null && !isAll && <> (was {pr.toFixed(1)} before)</>}. {r > 3 ? 'Recruiting drivers is the biggest growth lever.' : 'Supply is keeping up with demand.'}</>
                    )}
                  </p>
                </div>
              )
            }}
          </Async>
        </Card>
      </div>

      <div className="grid grid-cols-3 gap-3">
        <Async src={ins} boxed h="h-[68px]">{(s) => <Kpi label="Driver trips" value={n0(s.platform.driver_trips)} delta={dl(s.platform.driver_trips, ip?.platform.driver_trips)} />}</Async>
        <Async src={ins} boxed h="h-[68px]">{(s) => <Kpi label="Web bookings" value={n0(s.platform.bookings)} delta={dl(s.platform.bookings, ip?.platform.bookings)} />}</Async>
        <Async src={ins} boxed h="h-[68px]">{(s) => <Kpi label="Telegram signups" value={n0(s.platform.tg_users)} delta={dl(s.platform.tg_users, ip?.platform.tg_users)} />}</Async>
      </div>
    </div>
  )
}
