import type { DashboardData } from '../lib/api'

export default function SupplyGap({ d }: { d: DashboardData | null }) {
  const c = d?.counts
  if (!d || !c || !c.total) return null
  const paxPct = Math.round((c.passengers / c.total) * 100)
  const drivers = d.rides.length
  return (
    <div className="card border-amber/30 bg-amber/5 text-xs sm:text-sm p-3 flex items-start gap-2.5">
      <span className="text-base leading-none">📊</span>
      <span>
        <b className="text-amber">Supply gap:</b> {paxPct}% of all requests are passengers, only {drivers} driver
        {drivers === 1 ? '' : 's'} on platform. Recruiting drivers is the #1 growth lever.
      </span>
    </div>
  )
}
