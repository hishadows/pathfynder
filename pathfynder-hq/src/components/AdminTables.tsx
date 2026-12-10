import type { DashboardData } from '../lib/api'
import LoadError from './LoadError'

function timeAgo(iso: string | null) {
  if (!iso) return '—'
  const m = Math.floor((Date.now() - new Date(iso).getTime()) / 60000)
  if (Number.isNaN(m)) return '—'
  if (m < 1) return 'just now'
  if (m < 60) return `${m}m ago`
  const h = Math.floor(m / 60)
  return h < 24 ? `${h}h ago` : `${Math.floor(h / 24)}d ago`
}

const shortLbl = (s: string | null) =>
  s ? s.replace(/, Ontario, Canada/g, '').replace(/, ON, Canada/g, '').replace(/, Canada/g, '') : '—'

function fmtClock(t: string | null) {
  if (!t) return '—'
  const [h, m] = t.split(':').map((x) => parseInt(x, 10))
  if (Number.isNaN(h) || Number.isNaN(m)) return t
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h >= 12 ? 'PM' : 'AM'}`
}

function fmtDay(d: string | null) {
  if (!d) return '—'
  const dt = new Date(d + 'T00:00:00')
  return Number.isNaN(dt.getTime()) ? d : dt.toLocaleDateString('en-CA', { weekday: 'short', month: 'short', day: 'numeric' })
}

function Panel({ title, badge, children }: { title: string; badge: string; children: React.ReactNode }) {
  return (
    <div className="card overflow-hidden">
      <div className="flex items-center justify-between px-4 py-3 border-b border-border">
        <span className="font-display font-semibold text-sm">{title}</span>
        <span className="text-[10px] text-txt-muted">{badge}</span>
      </div>
      <div className="overflow-x-auto">{children}</div>
    </div>
  )
}

const TH = ({ children }: { children: React.ReactNode }) => (
  <th className="seclabel text-left font-semibold px-4 py-2 whitespace-nowrap">{children}</th>
)
const TD = ({ children, cls = '' }: { children: React.ReactNode; cls?: string }) => (
  <td className={`px-4 py-2 border-t border-border text-txt-dim whitespace-nowrap ${cls}`}>{children}</td>
)
const Empty = ({ cols, text }: { cols: number; text: string }) => (
  <tr><td colSpan={cols} className="text-center text-txt-muted py-6 text-xs">{text}</td></tr>
)

const statusCls = (s: string) =>
  s === 'open' || s === 'picked_up' ? 'bg-green/10 text-green border-green/20'
    : s === 'started' || s === 'confirmed' ? 'bg-accent/10 text-accent border-accent/20'
      : 'bg-surface2 text-txt-muted border-border'

const StatusPill = ({ s }: { s: string }) => (
  <span className={`pill border ${statusCls(s)}`}>{s}</span>
)

export default function AdminTables({ d, loading, onRetry }: { d: DashboardData | null; loading: boolean; onRetry: () => void }) {
  if (!d) {
    return loading
      ? <div className="card p-6 text-xs text-txt-muted text-center">Loading…</div>
      : <LoadError onRetry={onRetry} className="card p-3" />
  }
  return (
    <div className="flex flex-col gap-4">
      <Panel title="Driver trips" badge={`${d.rides.length} ${d.rides.length === 1 ? 'trip' : 'trips'}`}>
        <table className="w-full text-xs">
          <thead><tr><TH>Driver</TH><TH>Status</TH><TH>Pickup</TH><TH>Dropoff</TH><TH>Time</TH><TH>Date</TH><TH>Seats</TH><TH>Platform</TH></tr></thead>
          <tbody>
            {d.rides.map((r, i) => (
              <tr key={i}>
                <TD cls="text-txt">{r.driver_name || 'Driver'}</TD>
                <TD><StatusPill s={r.ride_status || 'open'} /></TD>
                <TD>{shortLbl(r.pickup_label)}</TD>
                <TD>{shortLbl(r.dropoff_label)}</TD>
                <TD>{fmtClock(r.departure_time)}</TD>
                <TD>{fmtDay(r.dates)}</TD>
                <TD>{r.available_seats ?? '—'}</TD>
                <TD>{r.platform || '—'}</TD>
              </tr>
            ))}
            {!d.rides.length && <Empty cols={8} text="No driver trips" />}
          </tbody>
        </table>
      </Panel>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <Panel title="Web bookings" badge={`${d.bookings.length} bookings · latest`}>
          <table className="w-full text-xs">
            <thead><tr><TH>Name</TH><TH>Pickup</TH><TH>Dropoff</TH><TH>Status</TH></tr></thead>
            <tbody>
              {d.bookings.map((b, i) => (
                <tr key={i}>
                  <TD cls="text-txt">{b.passenger_name_web || b.passenger_name || '—'}</TD>
                  <TD>{shortLbl(b.pickup_label)}</TD>
                  <TD>{shortLbl(b.dropoff_label)}</TD>
                  <TD><StatusPill s={b.status || 'pending'} /></TD>
                </tr>
              ))}
              {!d.bookings.length && <Empty cols={4} text="No bookings yet" />}
            </tbody>
          </table>
        </Panel>

        <Panel title="Telegram bot users" badge={`${d.tg_users.length} ${d.tg_users.length === 1 ? 'user' : 'users'}`}>
          <table className="w-full text-xs">
            <thead><tr><TH>Name</TH><TH>Username</TH><TH>WhatsApp</TH><TH>Joined</TH></tr></thead>
            <tbody>
              {d.tg_users.map((u, i) => (
                <tr key={i}>
                  <TD cls="text-txt">{u.name || '—'}</TD>
                  <TD cls="text-accent">{u.telegram_username ? `@${u.telegram_username}` : '—'}</TD>
                  <TD>{u.whatsapp_masked || '—'}</TD>
                  <TD>{timeAgo(u.created_at)}</TD>
                </tr>
              ))}
              {!d.tg_users.length && <Empty cols={4} text="No users" />}
            </tbody>
          </table>
        </Panel>
      </div>
    </div>
  )
}
