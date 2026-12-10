import { useEffect, useRef, useState } from 'react'
import {
  fetchWindowStats, fetchRangeStats, fetchInsights, fetchDashboardData,
  type WindowStats, type RangeStats, type InsightsData, type DashboardData,
} from './api'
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
  stats: Src<WindowStats>
  statsPrev: Src<WindowStats>
  rs: Src<RangeStats>
  ins: Src<InsightsData>
  insPrev: Src<InsightsData>
  dash: Src<DashboardData>
}

/** All range-dependent sources, loaded in parallel. Previous-period calls are skipped for "All time". */
export function useHqData(range: Range, isAll: boolean, authed: boolean, nonce: number): HqData {
  const prev = isAll ? null : prevRange(range.start, range.end)
  const k = `${range.start}|${range.end}`
  const pk = prev ? `${prev.start}|${prev.end}` : 'none'
  const on = authed
  return {
    range, isAll, prev,
    stats: useSource(on ? () => fetchWindowStats(range.start, range.end) : null, k, nonce),
    statsPrev: useSource(on && prev ? () => fetchWindowStats(prev.start, prev.end) : null, pk, nonce),
    rs: useSource(on ? () => fetchRangeStats(range.start, range.end) : null, k, nonce),
    ins: useSource(on ? () => fetchInsights(range.start, range.end) : null, k, nonce),
    insPrev: useSource(on && prev ? () => fetchInsights(prev.start, prev.end) : null, pk, nonce),
    dash: useSource(on ? () => fetchDashboardData(range.start, range.end) : null, k, nonce),
  }
}
