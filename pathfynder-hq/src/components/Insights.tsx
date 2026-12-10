import { useCallback, useEffect, useState } from 'react'
import {
  ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip, CartesianGrid, Legend,
} from 'recharts'
import { fetchDailySeries, type DayPoint, type RangeStats } from '../lib/api'
import type { Range } from './DateFilter'
import LoadError from './LoadError'

function Section({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="flex items-center gap-2 mb-2.5">
        <span className="seclabel whitespace-nowrap">{label}</span>
        <span className="flex-1 h-px bg-border" />
      </div>
      {children}
    </div>
  )
}

const tooltipStyle = {
  background: 'rgb(var(--c-surface3))', border: '1px solid rgb(var(--c-border2))', borderRadius: 8,
  fontSize: 12, color: 'rgb(var(--c-txt))',
}

export default function Insights({ range, rs, rsErr, onRetryRs }: {
  range: Range; rs: RangeStats | null; rsErr: boolean; onRetryRs: () => void
}) {
  const [daily, setDaily] = useState<DayPoint[]>([])
  const [dailyErr, setDailyErr] = useState(false)

  const loadDaily = useCallback(() => {
    setDailyErr(false)
    fetchDailySeries(range.start, range.end).then(setDaily).catch(() => setDailyErr(true))
  }, [range.start, range.end])

  useEffect(() => { loadDaily() }, [loadDaily])

  const corridors = rs?.corridors ?? []
  const groups = rs?.groups ?? []
  const corErr = rsErr
  const grpErr = rsErr
  const loadCor = onRetryRs
  const loadGrp = onRetryRs

  const maxCorridor = Math.max(1, ...corridors.map((c) => c.n))
  const maxGroup = Math.max(1, ...groups.map((g) => g.n))
  const shortCity = (s: string) => (s || '').split(',')[0]

  return (
    <div className="flex flex-col gap-5">
      <Section label="Message volume — Toronto days">
        <div className="card p-4">
          {dailyErr && <LoadError onRetry={loadDaily} />}
          <div className="h-[220px]">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={daily} margin={{ top: 6, right: 10, left: -18, bottom: 0 }}>
                <CartesianGrid stroke="rgb(var(--c-border))" vertical={false} />
                <XAxis dataKey="day" tick={{ fill: 'rgb(var(--c-txt-muted))', fontSize: 10 }} tickFormatter={(d) => d.slice(5)} minTickGap={24} />
                <YAxis tick={{ fill: 'rgb(var(--c-txt-muted))', fontSize: 10 }} />
                <Tooltip contentStyle={tooltipStyle} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Line type="monotone" dataKey="passengers" stroke="rgb(var(--c-purple))" strokeWidth={2} dot={false} />
                <Line type="monotone" dataKey="drivers" stroke="rgb(var(--c-green))" strokeWidth={2} dot={false} />
                <Line type="monotone" dataKey="total" stroke="rgb(var(--c-accent))" strokeWidth={2} dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </Section>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <Section label="Top corridors">
          <div className="card p-4 flex flex-col gap-2.5">
            {corridors.map((c, i) => (
              <div key={i} className="flex items-center gap-3 text-xs">
                <span className="w-[130px] sm:w-[180px] shrink-0 text-txt truncate">
                  {shortCity(c.pickup)} <span className="text-txt-muted">→</span> {shortCity(c.dropoff)}
                </span>
                <div className="flex-1 h-2 bg-surface2 rounded-full overflow-hidden">
                  <div className="h-full bg-accent rounded-full" style={{ width: `${(c.n / maxCorridor) * 100}%` }} />
                </div>
                <span className="font-display font-semibold text-txt w-10 text-right">{c.n.toLocaleString()}</span>
              </div>
            ))}
            {corErr ? <LoadError onRetry={loadCor} /> : !corridors.length && <div className="text-txt-muted text-xs py-4 text-center">No data</div>}
          </div>
        </Section>

        <Section label="Busiest groups">
          <div className="card p-4 flex flex-col gap-2.5">
            {groups.map((g, i) => (
              <div key={i} className="flex items-center gap-3 text-xs">
                <span className="w-[130px] sm:w-[180px] shrink-0 text-txt truncate">{g.group_name}</span>
                <div className="flex-1 h-2 bg-surface2 rounded-full overflow-hidden">
                  <div className="h-full bg-cyan rounded-full" style={{ width: `${(g.n / maxGroup) * 100}%` }} />
                </div>
                <span className="font-display font-semibold text-txt w-10 text-right">{g.n.toLocaleString()}</span>
              </div>
            ))}
            {grpErr ? <LoadError onRetry={loadGrp} /> : !groups.length && <div className="text-txt-muted text-xs py-4 text-center">No data</div>}
          </div>
        </Section>
      </div>
    </div>
  )
}
