import type { HqData } from '../lib/useHqData'
import type { Range } from '../lib/range'
import Feed from '../components/Feed'
import PowerUsers from '../components/PowerUsers'
import { Async, Card, DataList } from '../components/ui'

function timeAgo(iso: string | null) {
  if (!iso) return '—'
  const m = Math.floor((Date.now() - new Date(iso).getTime()) / 60000)
  if (Number.isNaN(m)) return '—'
  if (m < 1) return 'just now'
  if (m < 60) return `${m}m ago`
  const h = Math.floor(m / 60)
  return h < 24 ? `${h}h ago` : `${Math.floor(h / 24)}d ago`
}
const lbl = (s: string | null) =>
  s ? s.replace(/, Ontario, Canada/g, '').replace(/, ON, Canada/g, '').replace(/, Canada/g, '') : '—'

export default function Activity({ d, range, nonce }: { d: HqData; range: Range; nonce: number }) {
  const { dash, platforms, selected } = d
  const waOn = selected.includes('whatsapp')
  return (
    <div className="flex flex-col gap-4">
      <section>
        <h3 className="text-[13px] font-semibold text-txt mb-3">Ride feed</h3>
        <Feed range={range} platforms={platforms} key={nonce} />
      </section>
      <Card title="Power users" right="WhatsApp only">
        {waOn
          ? <PowerUsers range={range} key={`pu-${nonce}`} />
          : <div className="text-txt-muted text-[13px] py-6 text-center">Power users are only tracked for WhatsApp. Select WhatsApp to see them.</div>}
      </Card>
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <Card title="Web bookings" right={dash.data ? `${dash.data.bookings.length} latest` : undefined}>
          <Async src={dash} h="h-[120px]">
            {(x) => (
              <DataList rows={x.bookings} empty="No bookings in this period" cols={[
                { h: 'Name', cell: (b) => b.passenger_name_web || b.passenger_name || '—' },
                { h: 'Route', cell: (b) => <>{lbl(b.pickup_label).split(',')[0]} → {lbl(b.dropoff_label).split(',')[0]}</> },
                { h: 'Status', cell: (b) => <span className="pill bg-surface2 text-txt-dim">{b.status || 'pending'}</span> },
              ]} />
            )}
          </Async>
        </Card>
        <Card title="Telegram users" right={dash.data ? `${dash.data.tg_users.length} in period` : undefined}>
          <Async src={dash} h="h-[120px]">
            {(x) => (
              <DataList rows={x.tg_users} empty="No Telegram users in this period" cols={[
                { h: 'Name', cell: (u) => u.name || '—' },
                { h: 'Username', cell: (u) => (u.telegram_username ? `@${u.telegram_username}` : '—') },
                { h: 'WhatsApp', cell: (u) => u.whatsapp_masked || '—' },
                { h: 'Joined', cell: (u) => timeAgo(u.created_at) },
              ]} />
            )}
          </Async>
        </Card>
      </div>
    </div>
  )
}
