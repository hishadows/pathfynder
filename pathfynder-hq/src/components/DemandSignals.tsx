import type { DemandSignals as Sig } from '../lib/api'
import LoadError from './LoadError'

function Card({ label, value, sub, color }: { label: string; value: string; sub: string; color: string }) {
  return (
    <div className="card p-4 relative overflow-hidden">
      <div className="absolute inset-0 pointer-events-none" style={{ background: `linear-gradient(135deg, ${color}14, transparent 60%)` }} />
      <div className="seclabel mb-2 relative">{label}</div>
      <div className="font-display text-2xl font-bold leading-none relative" style={{ color }}>{value}</div>
      <div className="text-[11px] text-txt-muted mt-1.5 relative">{sub}</div>
    </div>
  )
}

/** Demand signals for the selected date range (from hq_range_stats). */
export default function DemandSignals({ sig, geo, error, onRetry }: { sig: Sig | null; geo: number | null; error?: boolean; onRetry: () => void }) {
  const n = (v: number | null | undefined) => (v == null ? '—' : Number(v).toLocaleString('en-CA'))
  if (error) return <LoadError onRetry={onRetry} className="card" />
  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
      <Card label="Urgent requests" value={n(sig?.urgent_count)} sub={`${sig?.urgent_pct ?? '—'}% of requests`} color="#f59e0b" />
      <Card label="Airport rides" value={n(sig?.airport_count)} sub="High-value trips" color="#a855f7" />
      <Card label="Daily / recurring" value={n(sig?.daily_count)} sub="Regular commuters" color="#06b6d4" />
      <Card label="Geo-coded requests" value={n(geo)} sub="Have lat/lng coords" color="#22c55e" />
    </div>
  )
}
