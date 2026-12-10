import { useEffect, useState } from 'react'
import { fetchPowerUsers, type FeedType, type PowerUser } from '../lib/api'
import type { Range } from '../lib/range'
import { maskPhone, shortCity } from './ui'

const LIMIT = 15

export default function PowerUsers({ range }: { range: Range }) {
  const [type, setType] = useState<FeedType>('all')
  const [rows, setRows] = useState<PowerUser[]>([])
  const [loading, setLoading] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [tries, setTries] = useState(0)

  useEffect(() => {
    let alive = true
    setLoading(true); setErr(null)
    fetchPowerUsers(range.start, range.end, type, LIMIT)
      .then((d) => { if (alive) setRows(d) })
      .catch((e) => { if (alive) { setErr(e?.message ?? 'Failed to load'); setRows([]) } })
      .finally(() => { if (alive) setLoading(false) })
    return () => { alive = false }
  }, [range.start, range.end, type, tries])

  const max = Math.max(1, ...rows.map((r) => r.msg_count))

  const TypeChip = ({ t, label }: { t: FeedType; label: string }) => (
    <button onClick={() => setType(t)}
      className={`chip ${type === t ? 'bg-accent border-accent text-white' : 'bg-surface border-border text-txt-dim'}`}>
      {label}
    </button>
  )

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
        <TypeChip t="all" label="All" />
        <TypeChip t="passenger" label="Passengers" />
        <TypeChip t="driver" label="Drivers" />
      </div>

      {err && (
        <div className="text-[13px] text-txt-muted text-center py-3">
          Couldn't load · <button type="button" onClick={() => setTries((t) => t + 1)} className="text-accent font-semibold">Retry</button>
        </div>
      )}

      {loading && Array.from({ length: 5 }).map((_, i) => <div key={i} className="h-12 rounded-xl bg-surface2 animate-pulse" />)}

      {!loading && rows.map((r, i) => {
        const phone = maskPhone(r.sender_number)
        return (
          <div key={r.sender_number ?? i} className="flex flex-col gap-1.5">
            <div className="flex items-baseline gap-2 text-[13px]">
              <span className="w-5 text-[11px] text-txt-muted shrink-0">{i + 1}</span>
              <span className="text-txt font-medium truncate">{r.sender_name || 'Unknown'}</span>
              {phone && <span className="text-[11px] text-txt-muted shrink-0">{phone}</span>}
              <span className="num text-[15px] ml-auto shrink-0">{r.msg_count.toLocaleString('en-CA')}</span>
            </div>
            <div className="pl-7 flex items-center gap-2">
              <div className="flex-1 h-1.5 bg-surface2 rounded-full overflow-hidden">
                <div className="h-full bg-accent rounded-full" style={{ width: `${(r.msg_count / max) * 100}%` }} />
              </div>
              <span className="text-[11px] shrink-0"><span className="text-purple font-semibold">{r.passenger_count}</span> <span className="text-txt-muted">pax</span> · <span className="text-green font-semibold">{r.driver_count}</span> <span className="text-txt-muted">drv</span></span>
            </div>
            {(r.top_pickup || r.top_dropoff) && (
              <div className="pl-7 text-[11px] text-txt-muted truncate">{shortCity(r.top_pickup)} → {shortCity(r.top_dropoff)}</div>
            )}
          </div>
        )
      })}

      {!loading && !rows.length && !err && <div className="text-txt-muted text-[13px] py-6 text-center">No power users in this period.</div>}
    </div>
  )
}
