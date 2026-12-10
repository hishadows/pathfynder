import {
  ResponsiveContainer, ComposedChart, Area, LineChart, Line, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid,
} from 'recharts'
import { fmtDayShort } from '../lib/time'
import { PLATFORMS, type Platform } from '../lib/platforms'

const axis = { fill: 'rgb(var(--c-txt-muted))', fontSize: 11 }
const grid = 'rgb(var(--c-border))'
const C = {
  accent: 'rgb(var(--c-accent))',
  purple: 'rgb(var(--c-purple))',
  green: 'rgb(var(--c-green))',
  muted: 'rgb(var(--c-txt-muted))',
}

function Tip({ active, payload, label, labelFmt }: any) {
  if (!active || !payload?.length) return null
  return (
    <div className="rounded-xl border border-border2 bg-surface px-3 py-2 text-[12px] shadow-lg">
      <div className="text-txt-muted mb-1">{labelFmt ? labelFmt(label, payload[0]?.payload) : label}</div>
      {payload.filter((p: any) => p.value != null).map((p: any) => (
        <div key={p.dataKey} className="flex items-center gap-2 text-txt">
          <span className="w-2 h-2 rounded-full" style={{ background: p.stroke || p.fill || p.color }} />
          <span className="text-txt-dim">{p.name}</span>
          <span className="font-semibold ml-auto pl-3">{Number(p.value).toLocaleString('en-CA')}</span>
        </div>
      ))}
    </div>
  )
}

const box = 'h-[220px] w-full'
const margin = { top: 6, right: 8, left: 0, bottom: 0 }

export interface Pt { i: number; day: string; prevDay?: string; cur: number; prev?: number | null }

/** This period (area) vs previous period (dashed), aligned by day index. */
export function CompareArea({ data, showPrev }: { data: Pt[]; showPrev: boolean }) {
  return (
    <div className={box}>
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={data} margin={margin}>
          <defs>
            <linearGradient id="gcur" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={C.accent} stopOpacity={0.28} />
              <stop offset="100%" stopColor={C.accent} stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke={grid} vertical={false} />
          <XAxis dataKey="day" tick={axis} tickLine={false} axisLine={false} tickFormatter={fmtDayShort} minTickGap={32} />
          <YAxis tick={axis} tickLine={false} axisLine={false} width={38} />
          <Tooltip content={<Tip labelFmt={(l: string, p: Pt) => (p?.prevDay && showPrev ? `${fmtDayShort(l)}  (prev ${fmtDayShort(p.prevDay)})` : fmtDayShort(l))} />} />
          {showPrev && <Line type="monotone" dataKey="prev" name="Previous" stroke={C.muted} strokeWidth={1.75} strokeDasharray="5 4" dot={false} isAnimationActive={false} />}
          <Area type="monotone" dataKey="cur" name="This period" stroke={C.accent} strokeWidth={2.25} fill="url(#gcur)" dot={false} isAnimationActive={false} />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  )
}

/** Passengers (purple) vs drivers (green) per day. */
export function PaxDriverLines({ data }: { data: { day: string; passengers: number; drivers: number }[] }) {
  return (
    <div className={box}>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={margin}>
          <CartesianGrid stroke={grid} vertical={false} />
          <XAxis dataKey="day" tick={axis} tickLine={false} axisLine={false} tickFormatter={fmtDayShort} minTickGap={32} />
          <YAxis tick={axis} tickLine={false} axisLine={false} width={38} />
          <Tooltip content={<Tip labelFmt={(l: string) => fmtDayShort(l)} />} />
          <Line type="monotone" dataKey="passengers" name="Passengers" stroke={C.purple} strokeWidth={2.25} dot={false} isAnimationActive={false} />
          <Line type="monotone" dataKey="drivers" name="Drivers" stroke={C.green} strokeWidth={2.25} dot={false} isAnimationActive={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  )
}

const hr = (h: number) => `${h % 12 || 12}${h >= 12 ? 'p' : 'a'}`

/** Grouped passengers/drivers bars. `kind` picks hour-of-day or weekday labels. */
export function PaxDriverBars({ data, kind }: { data: { k: number; passengers: number; drivers: number }[]; kind: 'hour' | 'dow' }) {
  const dows = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
  const fmt = (k: number) => (kind === 'hour' ? hr(k) : dows[k])
  return (
    <div className={box}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={margin} barGap={1} barCategoryGap={kind === 'hour' ? '12%' : '22%'}>
          <CartesianGrid stroke={grid} vertical={false} />
          <XAxis dataKey="k" tick={axis} tickLine={false} axisLine={false} tickFormatter={fmt} interval={kind === 'hour' ? 2 : 0} />
          <YAxis tick={axis} tickLine={false} axisLine={false} width={38} />
          <Tooltip cursor={{ fill: 'rgb(var(--c-surface2))' }} content={<Tip labelFmt={(l: number) => (kind === 'hour' ? `${l}:00` : dows[l])} />} />
          <Bar dataKey="passengers" name="Passengers" fill={C.purple} radius={[3, 3, 0, 0]} isAnimationActive={false} />
          <Bar dataKey="drivers" name="Drivers" fill={C.green} radius={[3, 3, 0, 0]} isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}

/** Daily posts stacked by platform (selected platforms only). */
export function PlatformStack({ data, platforms }: { data: { day: string; whatsapp: number; facebook: number; poparide: number }[]; platforms: Platform[] }) {
  return (
    <div className="h-[170px] w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={margin} barCategoryGap="14%">
          <CartesianGrid stroke={grid} vertical={false} />
          <XAxis dataKey="day" tick={axis} tickLine={false} axisLine={false} tickFormatter={fmtDayShort} minTickGap={32} />
          <YAxis tick={axis} tickLine={false} axisLine={false} width={38} />
          <Tooltip cursor={{ fill: 'rgb(var(--c-surface2))' }} content={<Tip labelFmt={(l: string) => fmtDayShort(l)} />} />
          {PLATFORMS.filter((p) => platforms.includes(p.key)).map((p) => (
            <Bar key={p.key} dataKey={p.key} name={p.label} stackId="p" fill={p.color} isAnimationActive={false} />
          ))}
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}
