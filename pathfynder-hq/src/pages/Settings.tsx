import { useEffect, useState } from 'react'
import { BackHeader, PageHeader } from '../components/Shell'
import Icon, { type IconName } from '../components/Icon'
import { Card, Part } from '../components/ui'
import { fetchAlerts, saveAlert, setPass, type AlertKey, type Alerts } from '../lib/api'
import { useData, refreshAll } from '../lib/useData'
import { useStore } from '../lib/store'
import { useDesktop } from '../lib/hooks'
import { currentEndpoint, pushProblem, setDeviceAlerts } from '../lib/push'
import { fmtStamp, fmtTime, hourLabel } from '../lib/time'
import type { ThemeMode } from '../lib/theme'

interface InstallEvent extends Event { prompt: () => Promise<void> }
let install: InstallEvent | null = null
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); install = e as InstallEvent })

function Switch({ title, sub, on, disabled, onChange }: { title: string; sub: string; on: boolean; disabled?: boolean; onChange: (on: boolean) => void }) {
  return (
    <label className="row center switch-row">
      <span className="row-main"><span className="switch-title">{title}</span><span className="quiet">{sub}</span></span>
      <span className="switch">
        <input type="checkbox" role="switch" checked={on} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
        <span />
      </span>
    </label>
  )
}

const RULES: [AlertKey, string, (v: number) => string][] = [
  ['short', 'A route is short of drivers', (v) => `${v} or more riders without a seat`],
  ['quiet', 'A source goes quiet', () => 'Longer than its usual gap'],
  ['offday', 'The day is far off normal', (v) => `${v}% above or below usual`],
  ['morning', 'Morning summary', () => 'Every day at 8:00 AM'],
  ['newroute', 'A new route appears', (v) => `${v} or more riders in a day`],
]

function AlertCards() {
  const [endpoint, setEndpoint] = useState<string | null | undefined>(undefined)
  useEffect(() => { void currentEndpoint().then(setEndpoint) }, [])
  const load = useData(endpoint === undefined ? null : `alerts:${endpoint}`, () => fetchAlerts(endpoint ?? null))
  const [saved, setSaved] = useState<Alerts>()
  const [device, setDevice] = useState<boolean>()
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  useEffect(() => { setSaved(undefined) }, [load.at])
  const problem = pushProblem()

  const run = async (job: () => Promise<void>) => {
    setBusy(true); setMessage('')
    try { await job() }
    catch (e) { setMessage((e as Error).message || 'That did not save. Try again.') }
    finally { setBusy(false) }
  }
  const setRule = (key: AlertKey, on: boolean, value: number | null) => run(async () => {
    const next = await saveAlert(key, on, value)
    setSaved(next)
  })

  return (
    <Part load={load} what="alerts">
      {(data) => {
        const d = saved ?? data
        const s = d.settings
        return (
          <>
            <Card title="Alert me when">
              <div className="rows">
                <Switch title="Alerts on this phone" sub={problem ?? 'Sent to this device'} on={device ?? data.device_on} disabled={busy || !!problem}
                  onChange={(on) => run(async () => { await setDeviceAlerts(on); setDevice(on) })} />
                {RULES.map(([key, title, sub]) => {
                  const rule = s[key] as { on: boolean; value?: number }
                  return <Switch key={key} title={title} sub={sub(rule.value ?? 0)} on={rule.on} disabled={busy}
                    onChange={(on) => setRule(key, on, rule.value ?? null)} />
                })}
              </div>
              {message && <span className="amber-text" role="alert">{message}</span>}
            </Card>
            <Card title="Quiet hours" aside={`${hourLabel(s.quiet_from).replace(' ', ':00 ')} to ${hourLabel(s.quiet_to).replace(' ', ':00 ')}`} />
            {d.recent.length > 0 && (
              <Card title="Recent alerts">
                <div className="rows">
                  {d.recent.map((r, i) => (
                    <div className="row stack" key={i}>
                      <span className="row-title">{r.title}</span>
                      <span className="quiet">{r.body}</span>
                      <span className="quiet">{fmtStamp(r.created_at)}</span>
                    </div>
                  ))}
                </div>
              </Card>
            )}
          </>
        )
      }}
    </Part>
  )
}

function Action({ icon, title, sub, onClick }: { icon: IconName; title: string; sub: string; onClick: () => void }) {
  return (
    <button type="button" className="row center action" onClick={onClick}>
      <Icon name={icon} />
      <span className="row-main"><span className="switch-title">{title}</span><span className="quiet">{sub}</span></span>
    </button>
  )
}

export default function Settings({ onLock }: { onLock: () => void }) {
  const { theme, setTheme } = useStore()
  const desktop = useDesktop()
  const [updated, setUpdated] = useState(Date.now())
  const [hint, setHint] = useState(false)
  const standalone = window.matchMedia('(display-mode: standalone)').matches

  const addHome = () => {
    if (install) void install.prompt()
    else setHint(true)
  }

  return (
    <>
      {desktop ? <PageHeader title="Settings" sub="Pathy HQ" /> : <BackHeader parent="now" title="Settings" sub="Pathy HQ" />}
      <main>
        <div className="narrow">
          <Card title="Look">
            <div className="segmented three-way" role="group" aria-label="Look">
              {([['auto', 'Match phone'], ['light', 'Light'], ['dark', 'Dark']] as [ThemeMode, string][]).map(([k, label]) =>
                <button key={k} type="button" aria-pressed={theme === k} onClick={() => setTheme(k)}>{label}</button>)}
            </div>
          </Card>
          <AlertCards />
          <Card title="Account">
            <div className="rows">
              <Action icon="refresh" title="Refresh everything" sub={`Updated ${fmtTime(updated)}`} onClick={() => { refreshAll(); setUpdated(Date.now()) }} />
              <Action icon="phone" title="Add Pathy HQ to home screen" sub={standalone ? 'Already added' : 'Opens like an app'} onClick={addHome} />
              <Action icon="lock" title="Lock HQ" sub="Asks for the passphrase again" onClick={() => { setPass(null); onLock() }} />
            </div>
            {hint && <span className="quiet" role="status">Open your browser menu (the Share button on iPhone), then choose Add to Home Screen.</span>}
          </Card>
          <span className="quiet pad">Times are Toronto time.</span>
        </div>
      </main>
    </>
  )
}
