import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { PLATFORMS, type Area, type Leaves, type Only, type Platform, type Query, type Role } from './api'
import { addDays, fmtDay, FIRST_DAY, todayStr } from './time'
import { readTheme, saveTheme, type ThemeMode } from './theme'

export type Preset = 'today' | 'yesterday' | '7d' | '30d' | 'all'
export type Range = { preset: Preset } | { preset: null; start: string; end: string }
export type Scope = 'main' | 'trends' | 'people'
export type Compare = 'usual' | 'yesterday' | 'last'
export interface Filters { role: Role | null; only: Only[]; leaves: Leaves | null }
export const NO_FILTERS: Filters = { role: null, only: [], leaves: null }

export const PRESETS: { key: Preset; chip: string; label: string }[] = [
  { key: 'today', chip: 'Today', label: 'Today' },
  { key: 'yesterday', chip: 'Yesterday', label: 'Yesterday' },
  { key: '7d', chip: '7 days', label: 'Last 7 days' },
  { key: '30d', chip: '30 days', label: 'Last 30 days' },
  { key: 'all', chip: 'All time', label: 'All time' },
]

export function resolveRange(r: Range): { start: string; end: string; label: string } {
  if (r.preset === null) {
    const label = r.start === r.end ? fmtDay(r.start) : `${fmtDay(r.start)} to ${fmtDay(r.end)}`
    return { start: r.start, end: r.end, label }
  }
  const t = todayStr()
  const [start, end] = {
    today: [t, t], yesterday: [addDays(t, -1), addDays(t, -1)], '7d': [addDays(t, -6), t],
    '30d': [addDays(t, -29), t], all: [FIRST_DAY, t],
  }[r.preset]
  return { start, end, label: PRESETS.find((p) => p.key === r.preset)!.label }
}

export interface Overlay { kind: 'date' | 'filters'; scope: Scope; anchor?: number }

interface Store {
  ranges: Record<Scope, Range>
  setRange: (s: Scope, r: Range) => void
  platforms: Platform[]
  setPlatforms: (p: Platform[]) => void
  area: Area
  setArea: (a: Area) => void
  compare: Compare
  setCompare: (c: Compare) => void
  filters: Filters
  setFilters: (f: Filters) => void
  rideSearch: string
  setRideSearch: (s: string) => void
  theme: ThemeMode
  setTheme: (t: ThemeMode) => void
  overlay: Overlay | null
  setOverlay: (o: Overlay | null) => void
  drivers: { a: string; b: string } | null
  setDrivers: (d: { a: string; b: string } | null) => void
}

const Ctx = createContext<Store | null>(null)
export const useStore = () => useContext(Ctx)!

export function useQuery(scope: Scope): Query & { label: string } {
  const { ranges, platforms, area } = useStore()
  return { ...resolveRange(ranges[scope]), platforms, area }
}
export const queryKey = (q: Query) => `${q.start}:${q.end}:${q.platforms.join(',')}:${q.area}`

const DEFAULT_RANGES: Record<Scope, Range> = { main: { preset: 'today' }, trends: { preset: '30d' }, people: { preset: '30d' } }

function stored<T>(store: 'sessionStorage' | 'localStorage', key: string, fallback: T): T {
  try { return JSON.parse(window[store].getItem(key) ?? 'null') ?? fallback } catch { return fallback }
}
function keep(store: 'sessionStorage' | 'localStorage', key: string, value: unknown) {
  try { window[store].setItem(key, JSON.stringify(value)) } catch { /* ignore */ }
}

const normalize = (list: Platform[]) => {
  const chosen = PLATFORMS.map((p) => p.key).filter((k) => list.includes(k))
  return chosen.length === PLATFORMS.length ? [] : chosen
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const [ranges, setRanges] = useState(() => ({ ...DEFAULT_RANGES, ...stored<Partial<Record<Scope, Range>>>('sessionStorage', 'hq_range', {}) }))
  const [platforms, setPlatformsState] = useState<Platform[]>(() =>
    normalize((new URLSearchParams(location.search).get('p') ?? '').split(',') as Platform[]))
  const [area, setAreaState] = useState<Area>(() => (stored<string>('localStorage', 'hq_area', 'ca') === 'all' ? 'all' : 'ca'))
  const [compare, setCompare] = useState<Compare>('usual')
  const [filters, setFilters] = useState<Filters>(NO_FILTERS)
  const [rideSearch, setRideSearch] = useState('')
  const [theme, setThemeState] = useState<ThemeMode>(readTheme)
  const [overlay, setOverlay] = useState<Overlay | null>(null)
  const [drivers, setDrivers] = useState<Store['drivers']>(null)

  useEffect(() => keep('sessionStorage', 'hq_range', ranges), [ranges])

  const value = useMemo<Store>(() => ({
    ranges,
    setRange: (s, r) => setRanges((all) => ({ ...all, [s]: r })),
    platforms,
    setPlatforms: (list) => {
      const next = normalize(list)
      setPlatformsState(next)
      const url = new URL(location.href)
      next.length ? url.searchParams.set('p', next.join(',')) : url.searchParams.delete('p')
      history.replaceState(null, '', url.pathname + url.search + url.hash)
    },
    area,
    setArea: (a) => { setAreaState(a); keep('localStorage', 'hq_area', a) },
    compare, setCompare,
    filters, setFilters,
    rideSearch, setRideSearch,
    theme,
    setTheme: (t) => { setThemeState(t); saveTheme(t) },
    overlay, setOverlay,
    drivers, setDrivers,
  }), [ranges, platforms, area, compare, filters, rideSearch, theme, overlay, drivers])

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}
