import type { AnchorHTMLAttributes, ButtonHTMLAttributes, ReactNode } from 'react'
import Icon, { type IconName } from './Icon'
import { initials } from '../lib/format'
import { fmtTime } from '../lib/time'
import type { Loaded } from '../lib/useData'

export function Card({ title, aside, children, className = '' }: { title?: ReactNode; aside?: ReactNode; children?: ReactNode; className?: string }) {
  return (
    <section className={`card ${className}`}>
      {title && (
        <div className="card-head">
          <h2>{title}</h2>
          {aside != null && <span className="quiet">{aside}</span>}
        </div>
      )}
      {children}
    </section>
  )
}

export function Chip({ on, children, ...rest }: { on: boolean } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button type="button" className="chip" aria-pressed={on} {...rest}>{children}</button>
}

export type Tone = 'green' | 'amber' | 'blue' | 'grey'
export const Tag = ({ tone, children }: { tone: Tone; children: ReactNode }) => <span className={`tag tag-${tone}`}>{children}</span>
export const RoleTag = ({ role }: { role: string }) =>
  role === 'rider' ? <Tag tone="blue">Rider</Tag> : role === 'driver' ? <Tag tone="green">Driver</Tag> : <Tag tone="grey">Other</Tag>

export function RouteName({ a, b, size = 'md', mark }: { a: string | null; b: string | null; size?: 'sm' | 'md' | 'lg' | 'xl'; mark?: string }) {
  if (!a && !b) return <span className={`route-name route-${size} no-place`}>Place not given</span>
  return (
    <span className={`route-name route-${size}`}>
      <span className="stop"><i className="dot-from" /><span>{highlight(a ?? 'Unknown', mark)}</span></span>
      <i className="dots" />
      <span className="sr-only">to</span>
      <span className="stop"><i className="dot-to" /><span>{highlight(b ?? 'Unknown', mark)}</span></span>
    </span>
  )
}

export function highlight(text: string, q?: string): ReactNode {
  const i = q ? text.toLowerCase().indexOf(q.toLowerCase()) : -1
  if (i < 0 || !q) return text
  return <>{text.slice(0, i)}<mark>{text.slice(i, i + q.length)}</mark>{text.slice(i + q.length)}</>
}

export const Avatar = ({ name, tone }: { name: string | null; tone: 'green' | 'blue' }) =>
  <span aria-hidden="true" className={`avatar tag-${tone}`}>{initials(name ?? '?')}</span>

export const Legend = ({ items }: { items: [string, string][] }) => (
  <div className="legend">
    {items.map(([label, color]) => <span key={label}><i style={{ background: `var(--${color})` }} />{label}</span>)}
  </div>
)

export function SplitBar({ riders, short, max = riders, h = 10 }: { riders: number; short: number; max?: number; h?: number }) {
  const m = Math.max(max, 1)
  const without = Math.min(short, riders)
  return (
    <span className="split" style={{ height: h }} aria-hidden="true">
      <span style={{ width: `${((riders - without) / m) * 100}%`, background: 'var(--rider)' }} />
      <span style={{ width: `${(without / m) * 100}%`, background: 'var(--short)' }} />
    </span>
  )
}

export function Button({ variant = 'primary', icon, children, className = '', ...rest }:
  { variant?: 'primary' | 'wa' | 'soft' | 'ghost'; icon?: IconName } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type="button" className={`btn btn-${variant} ${className}`} {...rest}>
      {icon && <Icon name={icon} size={18} />}<span>{children}</span>
    </button>
  )
}
export function LinkButton({ variant = 'ghost', children, className = '', ...rest }:
  { variant?: 'primary' | 'soft' | 'ghost' } & AnchorHTMLAttributes<HTMLAnchorElement>) {
  return <a className={`btn btn-${variant} ${className}`} {...rest}><span>{children}</span></a>
}

export function Empty({ icon, title, text, children }: { icon: IconName; title: string; text: ReactNode; children?: ReactNode }) {
  return (
    <div className="card empty">
      <span className="empty-icon"><Icon name={icon} size={32} /></span>
      <h2>{title}</h2>
      <p>{text}</p>
      {children}
    </div>
  )
}

export function ErrorCard({ what, at, retry }: { what: string; at?: number; retry: () => void }) {
  return (
    <section className="card" role="alert">
      <div className="error-head">
        <span className="amber-text"><Icon name="warn" size={22} /></span>
        <div>
          <b>Couldn't load {what}</b>
          <span>Tried 3 times.{at ? ` You are looking at what we had at ${fmtTime(at)}.` : ''}</span>
        </div>
      </div>
      <Button variant="ghost" icon="refresh" onClick={retry}>Try again</Button>
    </section>
  )
}

export function SkeletonCard({ rows = 3 }: { rows?: number }) {
  return (
    <section className="card" aria-busy="true" aria-label="Loading">
      <span className="skel" style={{ width: '40%', height: 18 }} />
      {Array.from({ length: rows }, (_, i) => (
        <div className="skel-row" key={i}>
          <span className="skel" style={{ width: 36, height: 36 }} />
          <span><span className="skel" style={{ width: '80%', height: 14 }} /><span className="skel" style={{ width: '60%', height: 12 }} /></span>
        </div>
      ))}
    </section>
  )
}

/** Error card above the last good content, skeleton before the first content. */
export function Part<T>({ load, what, rows, children }: { load: Loaded<T>; what: string; rows?: number; children: (data: T) => ReactNode }) {
  return (
    <>
      {load.failedAt && <ErrorCard what={what} at={load.at} retry={load.retry} />}
      {load.data !== undefined ? children(load.data) : !load.failedAt && <SkeletonCard rows={rows} />}
    </>
  )
}
