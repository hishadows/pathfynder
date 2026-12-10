import type { HqData } from '../lib/useHqData'
import { Async, BarList, Card, Delta, Empty, Legend, n0, pctOf, shortCity } from '../components/ui'
import { PaxDriverBars } from '../components/charts'

const routeKey = (r: { pickup: string; dropoff: string }) => `${r.pickup}→${r.dropoff}`
const Route = ({ r }: { r: { pickup: string; dropoff: string } }) => (
  <span className="text-txt">{shortCity(r.pickup)} <span className="text-txt-muted">→</span> {shortCity(r.dropoff)}</span>
)

function Small({ label, value, pct }: { label: string; value: number; pct: number }) {
  return (
    <div className="card p-4">
      <div className="text-[11px] font-medium text-txt-muted mb-2.5">{label}</div>
      <div className="num text-[26px]">{n0(value)}</div>
      <div className="text-[11px] text-txt-muted mt-2">{pct}% of passengers</div>
    </div>
  )
}

const NoTime = () => <div className="text-[13px] text-txt-muted py-6 text-center">Not available for Poparide (no post time)</div>

export default function Demand({ d }: { d: HqData }) {
  const { ins, insPrev, isAll, selected } = d
  const waOn = selected.includes('whatsapp')
  const hasPostTime = selected.some((k) => k !== 'poparide')
  const prevRoutes = new Map((insPrev.data?.routes ?? []).map((r) => [routeKey(r), r.passengers]))
  const havePrev = !isAll && !!insPrev.data

  return (
    <div className="flex flex-col gap-4">
      {waOn && (
        <div className="flex flex-col gap-2">
          <div className="seclabel">WhatsApp only</div>
          <div className="grid grid-cols-3 gap-3">
            <Async src={ins} boxed h="h-[68px]">{(s) => <Small label="Urgent" value={s.totals.urgent} pct={pctOf(s.totals.urgent, s.totals.passengers)} />}</Async>
            <Async src={ins} boxed h="h-[68px]">{(s) => <Small label="Airport" value={s.totals.airport} pct={pctOf(s.totals.airport, s.totals.passengers)} />}</Async>
            <Async src={ins} boxed h="h-[68px]">{(s) => <Small label="Daily" value={s.totals.daily} pct={pctOf(s.totals.daily, s.totals.passengers)} />}</Async>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card title="Top routes" right="passengers">
          <Async src={ins} h="h-[260px]">
            {(s) => !s.routes.length ? <Empty text="No routes in this period" /> : (
              <ol className="flex flex-col divide-y divide-border">
                {s.routes.map((r, i) => {
                  const pv = prevRoutes.get(routeKey(r))
                  return (
                    <li key={routeKey(r)} className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0 text-[13px]">
                      <span className="w-5 text-[11px] text-txt-muted">{i + 1}</span>
                      <span className="flex-1 min-w-0 truncate"><Route r={r} /></span>
                      {havePrev && (pv == null
                        ? <span className="pill bg-accent/10 text-accent">new</span>
                        : <Delta cur={r.passengers} prev={pv} />)}
                      <span className="num text-[15px] w-10 text-right">{n0(r.passengers)}</span>
                    </li>
                  )
                })}
              </ol>
            )}
          </Async>
        </Card>

        <Card title="Recruit drivers here" right={<Legend items={[{ label: 'Passengers', color: 'rgb(var(--c-purple))' }, { label: 'Drivers', color: 'rgb(var(--c-green))' }]} />}>
          <Async src={ins} h="h-[260px]">
            {(s) => !s.unmet.length ? <Empty text="No unmet routes (5+ passengers)" /> : (
              <ol className="flex flex-col divide-y divide-border">
                {s.unmet.map((r) => (
                  <li key={routeKey(r)} className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0 text-[13px]">
                    <span className="flex-1 min-w-0 truncate"><Route r={r} /></span>
                    <span className="num text-[15px] text-purple w-9 text-right">{n0(r.passengers)}</span>
                    <span className="text-txt-muted">vs</span>
                    <span className="num text-[15px] text-green w-9 text-right">{n0(r.drivers)}</span>
                  </li>
                ))}
              </ol>
            )}
          </Async>
        </Card>

        <Card title="Top pickup cities" right="passengers">
          <Async src={ins} h="h-[220px]">{(s) => <BarList color="purple" rows={s.top_pickups.map((c) => ({ label: c.city, value: c.n }))} />}</Async>
        </Card>
        <Card title="Top drop-off cities" right="passengers">
          <Async src={ins} h="h-[220px]">{(s) => <BarList color="purple" rows={s.top_dropoffs.map((c) => ({ label: c.city, value: c.n }))} />}</Async>
        </Card>

        <Card title="Busiest hours" right={<Legend items={[{ label: 'Passengers', color: 'rgb(var(--c-purple))' }, { label: 'Drivers', color: 'rgb(var(--c-green))' }]} />}>
          {!hasPostTime ? <NoTime /> : <Async src={ins} h="h-[220px]">{(s) => <PaxDriverBars kind="hour" data={s.hourly.map((h) => ({ k: h.hour, passengers: h.passengers, drivers: h.drivers }))} />}</Async>}
        </Card>
        <Card title="Busiest days" right={<Legend items={[{ label: 'Passengers', color: 'rgb(var(--c-purple))' }, { label: 'Drivers', color: 'rgb(var(--c-green))' }]} />}>
          {!hasPostTime ? <NoTime /> : <Async src={ins} h="h-[220px]">{(s) => <PaxDriverBars kind="dow" data={s.weekday.map((h) => ({ k: h.dow, passengers: h.passengers, drivers: h.drivers }))} />}</Async>}
        </Card>
      </div>
      {!isAll && <p className="text-[11px] text-txt-muted">Route changes compare against the previous period's top 10 routes.</p>}
    </div>
  )
}
