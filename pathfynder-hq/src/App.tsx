import { useEffect, useState } from 'react'
import Gate from './components/Gate'
import Header from './components/Header'
import DateBar, { PRESETS } from './components/DateBar'
import { BottomTabs, TopTabs, TABS, type TabKey } from './components/TabNav'
import Overview from './pages/Overview'
import Demand from './pages/Demand'
import Supply from './pages/Supply'
import Activity from './pages/Activity'
import Timeline from './pages/Timeline'
import { useHqData } from './lib/useHqData'
import type { Range } from './lib/range'
import { normalizePlatforms, readPlatformsFromUrl, writePlatformsToUrl, type Platform } from './lib/platforms'

function readTab(): TabKey {
  const h = location.hash.replace('#', '')
  return (TABS.find((t) => t.key === h)?.key ?? 'overview') as TabKey
}

export default function App() {
  const [authed, setAuthed] = useState(() => {
    try { return !!sessionStorage.getItem('hq_pass') } catch { return false }
  })
  const [range, setRange] = useState<Range>(PRESETS.find((p) => p.key === '30d')!.make()) // default: last 30 days
  const [activePreset, setActivePreset] = useState('30d')
  const [nonce, setNonce] = useState(0) // bump to force refresh
  const [tab, setTabState] = useState<TabKey>(readTab)
  const [platforms, setPlatformsState] = useState<Platform[]>(readPlatformsFromUrl)

  /** key null = All. Tap toggles; deselecting the last (or selecting all three) returns to All. */
  const onPlatform = (key: Platform | null) => {
    const next = key === null ? [] : normalizePlatforms(platforms.includes(key) ? platforms.filter((p) => p !== key) : [...platforms, key])
    setPlatformsState(next)
    writePlatformsToUrl(next)
  }

  const setTab = (t: TabKey) => { location.hash = t; setTabState(t); window.scrollTo({ top: 0 }) }
  useEffect(() => {
    const on = () => setTabState(readTab())
    window.addEventListener('hashchange', on)
    return () => window.removeEventListener('hashchange', on)
  }, [])

  const onPreset = (key: string) => {
    if (key === 'custom') { setActivePreset('custom'); return }
    const p = PRESETS.find((x) => x.key === key)
    if (p) { setRange(p.make()); setActivePreset(key) }
  }
  const onCustom = (start: string, end: string) => {
    const s = start <= end ? start : end
    const e = start <= end ? end : start
    setRange({ start: s, end: e, label: s === e ? s : `${s} → ${e}` })
    setActivePreset('custom')
  }

  useEffect(() => {
    const onUnauthorized = () => setAuthed(false)
    window.addEventListener('hq-unauthorized', onUnauthorized)
    return () => window.removeEventListener('hq-unauthorized', onUnauthorized)
  }, [])

  const isAll = activePreset === 'all'
  const d = useHqData(range, isAll, authed, nonce, platforms)

  if (!authed) return <Gate onPass={() => setAuthed(true)} />

  const refreshing = [d.ins, d.insPrev, d.dash].some((s) => s.loading)

  return (
    <div className="min-h-screen flex flex-col">
      <Header onRefresh={() => setNonce((n) => n + 1)} refreshing={refreshing} />
      <DateBar range={range} activePreset={activePreset} onPreset={onPreset} onCustom={onCustom} platforms={platforms} onPlatform={onPlatform} platformsOnly={tab === 'timeline'} />
      <main className="px-4 md:px-6 pt-4 pb-28 md:pb-10 flex flex-col gap-4 max-w-[1400px] w-full mx-auto">
        <TopTabs tab={tab} onTab={setTab} />
        {tab === 'overview' && <Overview d={d} />}
        {tab === 'demand' && <Demand d={d} />}
        {tab === 'supply' && <Supply d={d} />}
        {tab === 'activity' && <Activity d={d} range={range} nonce={nonce} />}
        {tab === 'timeline' && <Timeline platforms={platforms} nonce={nonce} />}
        <footer className="text-center text-[11px] text-txt-muted pt-4">
          Pathy HQ · times shown in America/Toronto · data stored UTC
        </footer>
      </main>
      <BottomTabs tab={tab} onTab={setTab} />
    </div>
  )
}
