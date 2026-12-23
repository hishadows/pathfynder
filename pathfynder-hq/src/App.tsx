import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { SECTIONS, Sidebar, TabBar } from './components/Shell'
import { SkeletonCard } from './components/ui'
import Sheet from './components/Sheet'
import DateSheet from './components/DateSheet'
import FiltersSheet from './components/FiltersSheet'
import GetDriversSheet from './components/GetDrivers'
import RideDetail from './components/RideDetail'
import { SearchDialog, SearchPage } from './components/SearchPanel'
import Icon from './components/Icon'
import Login from './pages/Login'
import Now from './pages/Now'
import Routes from './pages/Routes'
import RoutePage from './pages/RoutePage'
import Rides from './pages/Rides'
import PersonPage from './pages/PersonPage'
import { getPass } from './lib/api'
import { clearData } from './lib/useData'
import { StoreProvider, useStore } from './lib/store'
import { back, go, href, useRoute, type Route, type Screen } from './lib/route'
import { useDesktop, useOnline } from './lib/hooks'
import { lateCount, useNeeds, useSources } from './lib/needs'
import { fmtTime } from './lib/time'

// Less used screens load when first opened.
const People = lazy(() => import('./pages/People'))
const Trends = lazy(() => import('./pages/Trends'))
const Sources = lazy(() => import('./pages/Sources'))
const Settings = lazy(() => import('./pages/Settings'))

const AWAY_MS = 30 * 60000

const sectionOf: Record<Screen, Screen> = {
  now: 'now', routes: 'routes', route: 'routes', rides: 'rides', ride: 'rides', people: 'people', person: 'people',
  trends: 'trends', sources: 'sources', settings: 'settings', search: 'now',
}

/** The screen underneath a sheet or dialog: the last real page that was shown. */
function useBase(route: Route, desktop: boolean): Route {
  const over = route.screen === 'search' || (route.screen === 'ride' && !desktop)
  const last = useRef<Route>({ screen: route.screen === 'ride' ? 'rides' : 'now', args: [] })
  if (!over) last.current = route
  return over ? last.current : route
}

function Page({ route, desktop, onLock }: { route: Route; desktop: boolean; onLock: () => void }) {
  switch (route.screen) {
    case 'routes': return <Routes route={route} />
    case 'route':
      if (route.args.length !== 2) return <Routes route={route} />
      return desktop ? <Routes route={route} /> : <RoutePage key={route.args.join('>')} a={route.args[0]} b={route.args[1]} />
    case 'rides': case 'ride': return <Rides route={route} />
    case 'people': return <People route={route} />
    case 'person':
      if (!route.args[0]) return <People route={route} />
      return desktop ? <People route={route} /> : <PersonPage key={route.args[0]} refId={route.args[0]} />
    case 'trends': return <Trends />
    case 'sources': return <Sources />
    case 'settings': return <Settings onLock={onLock} />
    default: return <Now />
  }
}

function useShortcuts(enabled: boolean) {
  const { setOverlay, setTheme } = useStore()
  useEffect(() => {
    if (!enabled) return
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement
      if (e.metaKey || e.ctrlKey || e.altKey || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || document.querySelector('[role="dialog"]')) return
      if (e.key === '/') { e.preventDefault(); go('#search') }
      else if (/^[1-5]$/.test(e.key)) go(href(SECTIONS[Number(e.key) - 1]))
      else if (e.key === 'd' || e.key === 'D') { e.preventDefault(); setOverlay({ kind: 'date', scope: 'main' }) }
      else if (e.key === 't' || e.key === 'T') setTheme(document.documentElement.classList.contains('dark') ? 'light' : 'dark')
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [enabled, setOverlay, setTheme])
}

function OfflineBar() {
  const online = useOnline()
  const [since, setSince] = useState<number>()
  useEffect(() => { setSince(online ? undefined : Date.now()) }, [online])
  if (online) return null
  return (
    <div className="offline" role="status">
      <Icon name="offline" size={18} />No internet.{since ? ` Showing ${fmtTime(since)}.` : ''}
    </div>
  )
}

function DesktopSidebar({ active }: { active: Screen }) {
  const needs = useNeeds()
  const sources = useSources()
  return <Sidebar active={active} needs={needs.list.length} late={lateCount(sources.data)} />
}

function Shell({ onLock }: { onLock: () => void }) {
  const route = useRoute()
  const desktop = useDesktop()
  const base = useBase(route, desktop)
  const { overlay, setOverlay, drivers, setDrivers } = useStore()
  useShortcuts(true)

  // A new page starts at the top, and sheets never follow you to another page.
  const pageKey = desktop ? sectionOf[base.screen] : `${base.screen}/${base.args.join('/')}`
  useEffect(() => { window.scrollTo(0, 0) }, [pageKey])
  useEffect(() => { setOverlay(null); setDrivers(null) }, [route.screen, route.args[0], route.args[1]])

  const closeSearch = () => back(href(base.screen, ...base.args))
  const fullSearch = route.screen === 'search' && !desktop

  return (
    <div className={desktop ? 'app desktop' : 'app'}>
      {desktop && <DesktopSidebar active={sectionOf[base.screen]} />}
      <div className="content">
        <OfflineBar />
        {fullSearch ? <SearchPage /> : (
          <Suspense fallback={<main aria-busy="true"><SkeletonCard /></main>}>
            <Page route={base} desktop={desktop} onLock={onLock} />
          </Suspense>
        )}
      </div>
      {!desktop && !fullSearch && <TabBar active={base.screen === 'sources' || base.screen === 'settings' ? 'now' : sectionOf[base.screen]} />}
      {!desktop && route.screen === 'ride' && route.args[0] && (
        <Sheet title="Ride" onClose={() => back('#rides')}><RideDetail key={route.args[0]} refId={route.args[0]} /></Sheet>
      )}
      {desktop && route.screen === 'search' && <SearchDialog onClose={closeSearch} />}
      {overlay?.kind === 'date' && <DateSheet overlay={overlay} showCompare={overlay.scope === 'main'} />}
      {overlay?.kind === 'filters' && <FiltersSheet overlay={overlay} />}
      {drivers && <GetDriversSheet />}
    </div>
  )
}

export default function App() {
  const [authed, setAuthed] = useState(() => !!getPass())
  const [away, setAway] = useState(false)

  const lock = useCallback((wasAway = false) => {
    clearData()
    setAway(wasAway)
    setAuthed(false)
  }, [])

  useEffect(() => {
    const unauthorized = () => lock()
    let hiddenAt = 0
    const visibility = () => {
      if (document.visibilityState === 'hidden') hiddenAt = Date.now()
      else if (hiddenAt && Date.now() - hiddenAt > AWAY_MS && getPass()) {
        try { sessionStorage.removeItem('hq_pass') } catch { /* ignore */ }
        lock(true)
      }
    }
    window.addEventListener('hq-unauthorized', unauthorized)
    document.addEventListener('visibilitychange', visibility)
    return () => {
      window.removeEventListener('hq-unauthorized', unauthorized)
      document.removeEventListener('visibilitychange', visibility)
    }
  }, [lock])

  if (!authed) return <Login away={away} onPass={() => setAuthed(true)} />
  return (
    <StoreProvider>
      <Shell onLock={() => lock()} />
    </StoreProvider>
  )
}
