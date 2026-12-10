import { useEffect, useRef, useState } from 'react'
import { fetchInsights, fetchDashboardData, type InsightsData, type DashboardData } from './api'
import { PLATFORMS, type Platform } from './platforms'
import { prevRange } from './time'
import type { Range } from './range'

export interface Src<T> { data: T | null; loading: boolean; error: boolean; reload: () => void }

/** Load `fn` whenever key/nonce change. Pass null to disable (state is idle, no data, no error). */
export function useSource<T>(fn: (() => Promise<T>) | null, key: string, nonce: number): Src<T> {
  const [state, setState] = useState<{ data: T | null; loading: boolean; error: boolean }>({ data: null, loading: !!fn, error: false })
  const [tries, setTries] = useState(0)
  const ref = useRef(fn)
  ref.current = fn
  const enabled = fn !== null

  useEffect(() => {
    if (!enabled) { setState({ data: null, loading: false, error: false }); return }
    let alive = true
    setState({ data: null, loading: true, error: false })
    ref.current!()
      .then((data) => { if (alive) setState({ data, loading: false, error: false }) })
      .catch(() => { if (alive) setState({ data: null, loading: false, error: true }) })
    return () => { alive = false }
  }, [enabled, key, nonce, tries])

  return { ...state, reload: () => setTries((t) => t + 1) }
}

export interface HqData {
  range: Range
  isAll: boolean
  prev: { start: string; end: string } | null
  platforms: Platform[] // chosen platforms; empty = All
  selected: Platform[] // effective platforms (all three when All)
  ins: Src<InsightsData>
  insPrev: Src<InsightsData>
  dash: Src<DashboardData>
}

/** All range-dependent sources, loaded in parallel. Previous-period calls are skipped for "All time". */
export function useHqData(range: Range, isAll: boolean, authed: boolean, nonce: number, platforms: Platform[]): HqData {
  const prev = isAll ? null : prevRange(range.start, range.end)
  const pf = platforms.join(',') || 'all'
  const k = `${range.start}|${range.end}`
  const ik = `${k}|${pf}`
  const pk = prev ? `${prev.start}|${prev.end}|${pf}` : 'none'
  const on = authed
  return {
    range, isAll, prev, platforms,
    selected: platforms.length ? platforms : PLATFORMS.map((p) => p.key),
    ins: useSource(on ? () => fetchInsights(range.start, range.end, platforms) : null, ik, nonce),
    insPrev: useSource(on && prev ? () => fetchInsights(prev.start, prev.end, platforms) : null, pk, nonce),
    dash: useSource(on ? () => fetchDashboardData(range.start, range.end) : null, k, nonce),
  }
}
