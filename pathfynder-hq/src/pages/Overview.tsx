import { useMemo } from 'react'
import type { HqData } from '../lib/useHqData'
import { fillDays } from '../lib/time'
import { DAILY_ZERO } from '../lib/api'
import { PLATFORMS } from '../lib/platforms'
import { Async, Card, Delta, Kpi, Legend, n0, pctOf, ratio } from '../components/ui'
import { CompareArea, PlatformStack, type Pt } from '../components/charts'

export default function Overview({ d }: { d: HqData }) {
  const { ins, insPrev, isAll, range, prev, selected } = d
  const ip = insPrev.data

  const series: Pt[] = useMemo(() => {
    if (!ins.data) return []
    const cur = fillDays(range.start, range.end, ins.data.daily, DAILY_ZERO)
    const pv = prev && ip ? fillDays(prev.start, prev.end, ip.daily, DAILY_ZERO) : []
    return cur.map((c, i) => ({
      i, day: c.day, cur: c.passengers + c.drivers,
      prevDay: pv[i]?.day, prev: pv[i] ? pv[i].passengers + pv[i].drivers : null,
    }))
  }, [ins.data, ip, range.start, range.end, prev])

  const daily = useMemo(
    () => (ins.data ? fillDays(range.start, range.end, ins.data.daily, DAILY_ZERO) : []),
    [ins.data, range.start, range.end],
  )

  const showPrev = !isAll && !!ip

  const dl = (c: number, p: number | null | undefined) => (!isAll ? <Delta cur={c} prev={p} /> : null)

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
        <Async src={ins} boxed h="h-[68px]">{(s) => <Kpi label="Posts" value={n0(s.totals.total)} delta={dl(s.totals.total, ip?.totals.total)} />}</Async>
        <Async src={ins} boxed h="h-[68px]">{(s) => <Kpi label="Passengers" tone="bg-purple" value={n0(s.totals.passengers)} delta={dl(s.totals.passengers, ip?.totals.passengers)} />}</Async>
        <Async src={ins} boxed h="h-[68px]">{(s) => <Kpi label="Drivers" tone="bg-green" value={n0(s.totals.drivers)} delta={dl(s.totals.drivers, ip?.totals.drivers)} />}</Async>
        <Async src={ins} boxed h="h-[68px]">{(s) => <Kpi label="Unique passengers" tone="bg-purple" value={n0(s.totals.unique_passengers)} delta={dl(s.totals.unique_passengers, ip?.totals.unique_passengers)} />}</Async>
        {selected.includes('whatsapp') && <Async src={ins} boxed h="h-[68px]">{(s) => <Kpi label="Urgent · WhatsApp" value={n0(s.totals.urgent)} delta={dl(s.totals.urgent, ip?.totals.urgent)} />}</Async>}
        <Async src={ins} boxed h="h-[68px]">{(s) => <Kpi label="Active groups" value={n0(s.totals.groups)} delta={dl(s.totals.groups, ip?.totals.groups)} />}</Async>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card title="Posts per day" className="md:col-span-2"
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

      <Card title="By platform" right="posts · share of total">
        <Async src={ins} h="h-[200px]">
          {(s) => {
            const rows = selected.map((k) => s.by_platform.find((b) => b.platform === k) ?? { platform: k, total: 0, passengers: 0, drivers: 0 })
            const sum = rows.reduce((a, r) => a + r.total, 0)
            const max = Math.max(1, ...rows.map((r) => r.total))
            return (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5 md:gap-8">
                <div className="flex flex-col gap-4 justify-center">
                  {rows.map((r) => {
                    const meta = PLATFORMS.find((p) => p.key === r.platform)!
                    return (
                      <div key={r.platform}>
                        <div className="flex items-baseline gap-2 text-[13px] mb-1.5">
                          <span className="inline-block w-2 h-2 rounded-full shrink-0 self-center" style={{ background: meta.color }} />
                          <span className="text-txt">{meta.label}</span>
                          <span className="num text-[13px] text-txt ml-auto">{n0(r.total)}</span>
                          <span className="text-[11px] text-txt-muted w-9 text-right">{pctOf(r.total, sum)}%</span>
                        </div>
                        <div className="h-1.5 bg-surface2 rounded-full overflow-hidden">
                          <div className="h-full rounded-full" style={{ width: `${(r.total / max) * 100}%`, background: meta.color }} />
                        </div>
                      </div>
                    )
                  })}
                </div>
                <PlatformStack data={daily} platforms={selected} />
              </div>
            )
          }}
        </Async>
      </Card>

      <div className="grid grid-cols-3 gap-3">
        <Async src={ins} boxed h="h-[68px]">{(s) => <Kpi label="Driver trips" value={n0(s.platform.driver_trips)} delta={dl(s.platform.driver_trips, ip?.platform.driver_trips)} />}</Async>
        <Async src={ins} boxed h="h-[68px]">{(s) => <Kpi label="Web bookings" value={n0(s.platform.bookings)} delta={dl(s.platform.bookings, ip?.platform.bookings)} />}</Async>
        <Async src={ins} boxed h="h-[68px]">{(s) => <Kpi label="Telegram signups" value={n0(s.platform.tg_users)} delta={dl(s.platform.tg_users, ip?.platform.tg_users)} />}</Async>
      </div>
    </div>
  )
}
