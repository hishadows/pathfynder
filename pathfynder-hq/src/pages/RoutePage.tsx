import { BackHeader } from '../components/Shell'
import { Card, Part, SplitBar } from '../components/ui'
import { GetDriversCta, GoodToKnow, Last14, RouteDrivers, RouteNumbers, Waiting, WhenLeaving } from '../components/RouteParts'
import { fetchRoute, platformLabel } from '../lib/api'
import { queryKey, useQuery, useStore } from '../lib/store'
import { useData } from '../lib/useData'
import { todayStr } from '../lib/time'

/** Phone: one route on its own page. */
export default function RoutePage({ a, b }: { a: string; b: string }) {
  const q = useQuery('main')
  const { setDrivers } = useStore()
  const load = useData(`route:${a}>${b}:${queryKey(q)}`, () => fetchRoute(a, b, q), 30)
  const today = q.start === todayStr()
  return (
    <>
      <BackHeader parent="routes" title={`${a} → ${b}`} sub={`${q.label} · ${q.platforms.length ? q.platforms.map(platformLabel).join(' + ') : 'all sources'}`} />
      <main>
        <Part load={load} what="this route">
          {(r) => (
            <>
              <Card>
                <RouteNumbers r={r} today={today} />
                <SplitBar riders={r.riders} short={r.short} h={12} />
                <GetDriversCta onClick={() => setDrivers({ a, b })} />
              </Card>
              <Last14 r={r} period={q} />
              <Waiting r={r} />
              <RouteDrivers r={r} />
              <WhenLeaving r={r} />
              <GoodToKnow r={r} />
            </>
          )}
        </Part>
      </main>
    </>
  )
}
