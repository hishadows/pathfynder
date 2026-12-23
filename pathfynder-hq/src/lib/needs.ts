import { fetchNow, fetchRoutes, fetchSources, type Sources, platformLabel, type NowData, type Platform, type RouteRow } from './api'
import { queryKey, useQuery, useStore } from './store'
import { useData } from './useData'
import { todayStr, fmtQuiet, fmtStamp } from './time'
import { num, plural } from './format'

export function useNowData(day: string) {
  const { platforms, area } = useStore()
  return useData(`now:${day}:${platforms}:${area}`, () => fetchNow(day, platforms, area), 30)
}
export function useRoutesData() {
  const q = useQuery('main')
  return useData(`routes:${queryKey(q)}`, () => fetchRoutes(q), 30)
}

export const useSources = () => useData('sources', fetchSources, 30)
export const lateCount = (d?: Sources) => (d ? [d.whatsapp, d.facebook, d.poparide].filter((s) => s.late).length : 0)

export const lateSources = (now: NowData | undefined, chosen: Platform[]) =>
  now?.platforms.filter((p) => p.late && (!chosen.length || chosen.includes(p.platform))) ?? []

export interface Need { key: string; kind: 'route' | 'source'; title: string; sub: string; route?: RouteRow }

/** What needs a person: routes with 5 or more riders without a seat (top 3) and late sources. */
export function useNeeds() {
  const { platforms } = useStore()
  const now = useNowData(todayStr())
  const routes = useRoutesData()
  const late = lateSources(now.data, platforms)
  const list: Need[] = [
    ...(routes.data?.rows ?? []).filter((r) => r.short >= 5).slice(0, 3).map((r): Need => ({
      key: `${r.a}>${r.b}`, kind: 'route', route: r,
      title: `${num(r.short)} riders have no seat to ${r.b}`,
      sub: `${r.a} → ${r.b} · ${plural(r.riders, 'rider')}, ${plural(r.drivers, 'driver')}`,
    })),
    ...late.map((p): Need => ({
      key: p.platform, kind: 'source',
      title: p.last_ts ? `${platformLabel(p.platform)} has been quiet for ${fmtQuiet(p.last_ts)}` : `${platformLabel(p.platform)} is late`,
      sub: p.last_ts ? `Last post collected ${fmtStamp(p.last_ts).replace('Today, ', '')}` : '',
    })),
  ]
  return { list, late: late.length, ready: !!(now.data && routes.data) }
}
