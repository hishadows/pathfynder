import type { RangeCounts } from '../lib/api'
import LoadError from './LoadError'

export default function SupplyGap({ counts, trips, error, onRetry }: { counts: RangeCounts | null; trips: number | null; error?: boolean; onRetry: () => void }) {
  if (error) return <LoadError onRetry={onRetry} className="card" />
  const c = counts
  if (!c || !c.total || trips == null) return null
  const paxPct = Math.round((c.passengers / c.total) * 100)
  const drivers = trips
  return (
    <div className="card border-amber/30 bg-amber/5 text-xs sm:text-sm p-3 flex items-start gap-2.5">
      <span className="text-base leading-none">📊</span>
      <span>
        <b className="text-amber">Supply gap:</b> {paxPct}% of requests in this range are passengers, only {drivers} driver
        {drivers === 1 ? ' trip' : ' trips'} on platform. Recruiting drivers is the #1 growth lever.
      </span>
    </div>
  )
}
