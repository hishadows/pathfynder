import { BackHeader, PageHeader } from '../components/Shell'
import Icon from '../components/Icon'
import { Part, Tag, type Tone } from '../components/ui'
import type { Sources as Data } from '../lib/api'
import { lateCount, useSources } from '../lib/needs'
import { useDesktop } from '../lib/hooks'
import { fmtQuiet, fmtSeen, fmtTime } from '../lib/time'
import { num } from '../lib/format'


function SourceCard({ name, sub, state, tone, rows = [], note, noteWarn }: {
  name: string; sub: string; state?: string; tone?: Tone; rows?: [string, string | null][]; note?: string | null; noteWarn?: boolean
}) {
  const late = tone === 'amber'
  const shown = rows.filter(([, v]) => v !== null)
  return (
    <section className="card">
      <div className="inline gap12">
        <span className={`source-icon tag-${tone ?? 'grey'}`}><Icon name={late ? 'warn' : tone ? 'check' : 'data'} /></span>
        <div className="grow"><h2>{name}</h2><span className="quiet">{sub}</span></div>
        {state && tone && <Tag tone={tone}>{state}</Tag>}
      </div>
      {shown.length > 0 && (
        <dl className="pairs">{shown.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
      )}
      {note && <span className={noteWarn ? 'source-note amber-text' : 'source-note'}>{note}</span>}
    </section>
  )
}

const sourceNote = (note: string) => {
  if (note.trim().toLowerCase() === 'stopped: rate limited') return 'Stopped: the site limited how often we can read it.'
  return note.charAt(0).toUpperCase() + note.slice(1)
}

const state = (late: boolean) => ({ state: late ? 'Late' : 'Working', tone: (late ? 'amber' : 'green') as Tone })
const last = (label: string, ts: string | null, today: number) =>
  [ts ? `${label} ${fmtSeen(ts)}` : `No ${label.toLowerCase().replace('last ', '')} yet`, `${num(today)} today`].join(' · ')

function Cards({ d }: { d: Data }) {
  const next = (ts: string | null) => (ts ? fmtSeen(ts) === fmtTime(ts) ? fmtTime(ts) : `${fmtSeen(ts)}, ${fmtTime(ts)}` : null)
  const quiet = (late: boolean, ts: string | null): [string, string | null] => ['Now quiet for', late && ts ? fmtQuiet(ts) : null]
  const fresh = d.cache.updated_at ? Date.now() - Date.parse(d.cache.updated_at) < 20 * 60000 : false
  return (
    <>
      <SourceCard name="WhatsApp" sub={last('Last post', d.whatsapp.last_ts, d.whatsapp.today)} {...state(d.whatsapp.late)}
        rows={[['Groups listening', num(d.whatsapp.groups)], ['Location not found', num(d.whatsapp.nolocation)], quiet(d.whatsapp.late, d.whatsapp.last_ts)]}
        note={d.whatsapp.late ? 'Check that the WhatsApp collector is running.' : null} noteWarn />
      <SourceCard name="Facebook" sub={last('Last post', d.facebook.last_ts, d.facebook.today)} {...state(d.facebook.late)}
        rows={[['Last run', d.facebook.last_run ? fmtSeen(d.facebook.last_run) : null], quiet(d.facebook.late, d.facebook.last_ts), ['Repeats removed', num(d.facebook.repeats)], ['Next run expected', next(d.facebook.next_run)]]}
        note={d.facebook.late ? 'Check the Facebook collector.' : null} noteWarn />
      <SourceCard name="Poparide" sub={last('Last run', d.poparide.last_run, d.poparide.today)} {...state(d.poparide.late)}
        rows={[quiet(d.poparide.late, d.poparide.last_run), ['Next run expected', next(d.poparide.next_run)]]}
        note={d.poparide.note ? sourceNote(d.poparide.note) : 'Poparide gives no post time, so its times show when we saw the ride.'} noteWarn={!!d.poparide.note} />
      <SourceCard name="WhatsApp bot" sub={d.bot.last_ts ? `Last reply ${fmtSeen(d.bot.last_ts)}` : 'No reply yet'}
        {...(d.bot.today > 0 ? { state: 'Working', tone: 'green' as Tone } : {})} rows={[['Replies today', num(d.bot.today)]]} />
      <SourceCard name="Saved totals" sub={d.cache.updated_at ? `Updated ${fmtSeen(d.cache.updated_at)}` : 'Not updated yet'}
        {...(d.cache.updated_at ? { state: fresh ? 'Fresh' : 'Old', tone: (fresh ? 'green' : 'amber') as Tone } : {})}
        rows={[['Outside Canada, posts today', num(d.outside.today)]]} />
    </>
  )
}

export default function Sources() {
  const load = useSources()
  const desktop = useDesktop()
  const d = load.data
  const late = lateCount(d)
  const sub = d ? `${[d.whatsapp, d.facebook, d.poparide].length - late + (d.bot.today > 0 ? 1 : 0)} working, ${late} late` : ' '
  return (
    <>
      {desktop ? <PageHeader title="Sources" sub={sub} /> : <BackHeader parent="now" title="Sources" sub={sub} />}
      <main>
        <Part load={load} what="sources">{(data) => <div className={desktop ? 'source-grid' : 'stack-list'}><Cards d={data} /></div>}</Part>
      </main>
    </>
  )
}
