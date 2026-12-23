import { useCallback, useEffect, useRef, useState } from 'react'

interface Entry { data: unknown; at: number }
const cache = new Map<string, Entry>()
export const clearData = () => cache.clear()
export const refreshAll = () => window.dispatchEvent(new Event('hq-refresh'))

export interface Loaded<T> {
  data: T | undefined
  /** when the shown data was fetched */
  at: number | undefined
  /** when the latest try failed; undefined while things work */
  failedAt: number | undefined
  retry: () => void
}

/** Keeps the last good data per key, refreshes it quietly while the tab is visible. `every` is in seconds. */
export function useData<T>(key: string | null, fetcher: () => Promise<T>, every?: number): Loaded<T> {
  const [, render] = useState(0)
  const [failed, setFailed] = useState<{ key: string; at: number } | null>(null)
  const fn = useRef(fetcher)
  fn.current = fetcher
  const busy = useRef(new Set<string>())
  const alive = useRef(true)

  const load = useCallback(() => {
    if (!key || busy.current.has(key)) return
    busy.current.add(key)
    fn.current()
      .then((data) => {
        cache.set(key, { data, at: Date.now() })
        if (alive.current) { setFailed((f) => (f?.key === key ? null : f)); render((n) => n + 1) }
      })
      .catch(() => { if (alive.current) setFailed({ key, at: Date.now() }) })
      .finally(() => busy.current.delete(key))
  }, [key])

  useEffect(() => {
    alive.current = true
    load()
    const visible = () => document.visibilityState === 'visible' && navigator.onLine
    const onShow = () => { if (visible()) load() }
    const timer = every ? window.setInterval(onShow, every * 1000) : undefined
    if (every) document.addEventListener('visibilitychange', onShow)
    window.addEventListener('online', load)
    window.addEventListener('hq-refresh', load)
    return () => {
      alive.current = false
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', onShow)
      window.removeEventListener('online', load)
      window.removeEventListener('hq-refresh', load)
    }
  }, [load, every])

  const entry = key ? cache.get(key) : undefined
  return {
    data: entry?.data as T | undefined,
    at: entry?.at,
    failedAt: failed && failed.key === key ? failed.at : undefined,
    retry: load,
  }
}
