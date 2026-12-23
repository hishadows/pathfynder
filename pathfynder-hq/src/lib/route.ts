import { useEffect, useState } from 'react'

export type Screen = 'now' | 'routes' | 'route' | 'rides' | 'ride' | 'people' | 'person' | 'trends' | 'sources' | 'settings' | 'search'
export interface Route { screen: Screen; args: string[] }

const SCREENS: Screen[] = ['now', 'routes', 'route', 'rides', 'ride', 'people', 'person', 'trends', 'sources', 'settings', 'search']
const OLD: Record<string, string> = { overview: 'now', demand: 'routes', supply: 'people/trips', activity: 'rides', timeline: 'rides' }

export function parseHash(hash: string): Route {
  let h = hash.replace(/^#/, '')
  h = OLD[h] ?? h
  const [head, ...args] = h.split('/')
  const screen = SCREENS.includes(head as Screen) ? (head as Screen) : 'now'
  return { screen, args: args.map((a) => { try { return decodeURIComponent(a) } catch { return a } }) }
}

export const href = (...parts: string[]) => `#${parts.map(encodeURIComponent).join('/')}`
export const routeHref = (a: string, b: string) => href('route', a, b)
export const rideHref = (ref: string) => href('ride', ref)
export const personHref = (ref: string) => href('person', ref)

let moves = 0
export const go = (to: string) => { location.hash = to }
/** Back inside the app, or to a sensible parent when the app was opened on this link. */
export function back(fallback: string) {
  if (moves > 0) history.back()
  else location.replace(fallback)
}

export function useRoute(): Route {
  const [route, setRoute] = useState(() => parseHash(location.hash))
  useEffect(() => {
    const old = OLD[location.hash.slice(1)]
    if (old) history.replaceState(null, '', `${location.pathname}${location.search}#${old}`)
    const on = () => { moves++; setRoute(parseHash(location.hash)) }
    window.addEventListener('hashchange', on)
    return () => window.removeEventListener('hashchange', on)
  }, [])
  return route
}
