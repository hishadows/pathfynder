import type { ReactNode } from 'react'
import type { Src } from '../lib/useHqData'
import LoadError from './LoadError'

export const n0 = (v: number | null | undefined) => (v == null ? '—' : Number(v).toLocaleString('en-CA'))
export const shortCity = (s: string | null | undefined) => (s || '').split(',')[0] || '—'
export const ratio = (a: number, b: number) => (b > 0 ? a / b : null)
export const pctOf = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 100) : 0)

/** Light skeleton while loading, LoadError + Retry on failure, otherwise render children with the data. */
export function Async<T>({ src, h = 'h-24', boxed, children }: { src: Src<T>; h?: string; boxed?: boolean; children: (d: T) => ReactNode }) {
  const wrap = (el: ReactNode) => (boxed ? <div className="card p-4">{el}</div> : el)
  if (src.error) return wrap(<LoadError onRetry={src.reload} />)
  if (src.loading || !src.data) return wrap(<div className={`${h} rounded-xl bg-surface2 animate-pulse`} />)
  return <>{children(src.data)}</>
}

export function Card({ title, right, children, className = '' }: { title?: string; right?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`card p-4 ${className}`}>
      {(title || right) && (
        <div className="flex items-center justify-between gap-2 mb-3">
          <h3 className="text-[13px] font-semibold text-txt">{title}</h3>
          {right && <div className="text-[11px] text-txt-muted">{right}</div>}
        </div>
      )}
      {children}
    </section>
  )
}

/** ▲/▼ vs previous period. Hidden when there is no usable previous value. */
export function Delta({ cur, prev, className = '' }: { cur: number | null | undefined; prev: number | null | undefined; className?: string }) {
  if (cur == null || prev == null || !prev) return null
  const pct = ((cur - prev) / prev) * 100
  const rounded = Math.round(Math.abs(pct))
  if (rounded === 0) return <span className={`text-[11px] font-semibold text-txt-muted ${className}`}>● 0%</span>
  const up = pct > 0
  return (
    <span className={`text-[11px] font-semibold whitespace-nowrap ${up ? 'text-green' : 'text-red'} ${className}`}>
      {up ? '▲' : '▼'} {rounded.toLocaleString('en-CA')}%
    </span>
  )
}

export function Legend({ items }: { items: { label: string; color: string; dashed?: boolean }[] }) {
  return (
    <div className="flex items-center gap-3 text-[11px] text-txt-muted">
      {items.map((i) => (
        <span key={i.label} className="flex items-center gap-1.5">
          <span className="inline-block w-3 h-0 border-t-2" style={{ borderColor: i.color, borderStyle: i.dashed ? 'dashed' : 'solid' }} />
          {i.label}
        </span>
      ))}
    </div>
  )
}

const BAR = { accent: 'bg-accent', purple: 'bg-purple', green: 'bg-green' }

/** Horizontal bar list (label, bar, value). */
export function BarList({ rows, color = 'accent' }: { rows: { label: string; value: number }[]; color?: 'accent' | 'purple' | 'green' }) {
  const max = Math.max(1, ...rows.map((r) => r.value))
  if (!rows.length) return <div className="text-[13px] text-txt-muted py-6 text-center">No data in this period</div>
  return (
    <div className="flex flex-col gap-3">
      {rows.map((r, i) => (
        <div key={`${r.label}-${i}`}>
          <div className="flex items-baseline justify-between gap-3 text-[13px] mb-1">
            <span className="text-txt truncate">{r.label}</span>
            <span className="num text-[13px] text-txt">{n0(r.value)}</span>
          </div>
          <div className="h-1.5 bg-surface2 rounded-full overflow-hidden">
            <div className={`h-full rounded-full ${BAR[color]}`} style={{ width: `${(r.value / max) * 100}%` }} />
          </div>
        </div>
      ))}
    </div>
  )
}

export function Empty({ text }: { text: string }) {
  return <div className="text-[13px] text-txt-muted py-6 text-center">{text}</div>
}

/** Table on md+, stacked cards on phones. First column is the card title. */
export interface Col<T> { h: string; cell: (r: T) => ReactNode; cls?: string }
export function DataList<T>({ rows, cols, empty }: { rows: T[]; cols: Col<T>[]; empty: string }) {
  if (!rows.length) return <Empty text={empty} />
  const [first, ...rest] = cols
  return (
    <>
      <div className="md:hidden flex flex-col divide-y divide-border">
        {rows.map((r, i) => (
          <div key={i} className="py-3 first:pt-0 last:pb-0">
            <div className="text-[13px] font-semibold text-txt mb-1.5">{first.cell(r)}</div>
            <div className="grid grid-cols-2 gap-x-4 gap-y-1">
              {rest.map((c) => (
                <div key={c.h} className="min-w-0">
                  <span className="text-[11px] text-txt-muted">{c.h}</span>
                  <div className="text-[13px] text-txt-dim break-words">{c.cell(r)}</div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
      <div className="hidden md:block overflow-x-auto -mx-4">
        <table className="w-full text-[13px]">
          <thead>
            <tr>{cols.map((c) => <th key={c.h} className="seclabel text-left font-semibold px-4 py-2 whitespace-nowrap">{c.h}</th>)}</tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i}>
                {cols.map((c, j) => (
                  <td key={c.h} className={`px-4 py-2.5 border-t border-border whitespace-nowrap ${j === 0 ? 'text-txt font-medium' : 'text-txt-dim'} ${c.cls ?? ''}`}>{c.cell(r)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  )
}

export const maskPhone = (n: number | string | null | undefined) => {
  if (n == null) return null
  const s = String(n)
  return `+••• ${s.slice(-4)}`
}

/** Card with one big number and an optional delta line. */
export function Kpi({ label, value, delta, tone }: { label: string; value: string; delta?: ReactNode; tone?: string }) {
  return (
    <div className="card p-4">
      <div className="text-[11px] font-medium text-txt-muted mb-2.5 flex items-center gap-1.5">
        {tone && <span className={`w-2 h-2 rounded-full ${tone}`} />}{label}
      </div>
      <div className="num text-[28px]">{value}</div>
      <div className="mt-2 h-4">{delta}</div>
    </div>
  )
}
