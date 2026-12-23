import { supabase } from './supabase'
import { maskPhone } from './format'
import { utcRange } from './time'

export type Platform = 'whatsapp' | 'facebook' | 'poparide'
export type Role = 'rider' | 'driver' | 'other'
export type Area = 'ca' | 'all'
export type Only = 'noseat' | 'urgent' | 'airport' | 'daily' | 'nolocation'
export type Leaves = 'today' | 'tomorrow' | 'weekend'
export const PLATFORMS: { key: Platform; label: string }[] = [
  { key: 'whatsapp', label: 'WhatsApp' }, { key: 'facebook', label: 'Facebook' }, { key: 'poparide', label: 'Poparide' },
]
export const platformLabel = (p: string) => PLATFORMS.find((x) => x.key === p)?.label ?? p

/** Common arguments of every filtered call. */
export interface Query { start: string; end: string; platforms: Platform[]; area: Area }

export interface Counts { total: number; riders: number; drivers: number }
export interface HourRow { h: number; riders: number; drivers: number; usual: number; yesterday: number }
export interface NowData {
  day: string; is_today: boolean; now_sec: number
  today: Counts; yesterday: Counts & { full: number }; usual: Counts & { full: number }
  hours: HourRow[]
  /** platforms behind today, yesterday, usual and hours */
  compared?: Platform[]
  short: { now: number; yesterday: number; routes: number; route_riders: number; seats: number }
  hq: { trips: number; bookings: number; telegram: number; trips_y: number; bookings_y: number; telegram_y: number }
  platforms: { platform: Platform; total: number; last_ts: string | null; late: boolean }[]
}
export interface Summary {
  totals: Counts & {
    unique_riders: number; unique_drivers: number; urgent: number; airport: number; daily: number; groups: number
    trips: number; bookings: number; telegram: number; short: number; route_riders: number; seats: number
  }
  daily: { day: string; riders: number; drivers: number; whatsapp: number; facebook: number; poparide: number }[]
  hourly: { h: number; riders: number; drivers: number }[]
  weekday: { dow: number; riders: number; drivers: number; days: number }[]
  from: { city: string; n: number }[]
  to: { city: string; n: number }[]
  groups: { name: string; n: number }[]
  by_platform: (Counts & { platform: Platform })[]
}
export interface RouteRow {
  a: string; b: string; riders: number; drivers: number; seats: number; short: number; prev_riders: number
  busy_from: number | null; busy_to: number | null; is_new: boolean
}
export interface RoutesData { total_routes: number; total_short: number; rows: RouteRow[] }
export interface RouteDetail {
  a: string; b: string; riders: number; drivers: number; seats: number; short: number; prev_riders: number
  days: { day: string; riders: number; drivers: number }[]
  waiting: { ref: string; name: string | null; platform: Platform; ride_date: string | null; ride_time: string | null; ts: string }[]
  route_drivers: { ref: string; name: string | null; platform: Platform; trips: number; last_ts: string }[]
  route_drivers_total: number
  heat: number[][]
  price: { median: number; n: number; source: string } | null
  back: { riders: number; drivers: number } | null
  close: { b: string; drivers: number }[]
  groups: { name: string; drivers: number; posts: number; link: string | null }[]
}
export interface FeedRow {
  ref: string; ts: string; platform: Platform; role: Role; name: string | null; a: string | null; b: string | null
  group: string | null; ride_date: string | null; ride_time: string | null
  urgent: boolean; airport: boolean; daily: boolean; nolocation: boolean; seats: number | null; price: string | number | null
}
export interface Feed {
  total: number
  counts: { all: number; rider: number; driver: number; noseat: number; urgent: number; airport: number; daily: number; nolocation: number }
  rows: FeedRow[]
}
export interface Ride {
  ref: string; ts: string; platform: Platform; role: Role; name: string | null; a: string | null; b: string | null
  pickup: string | null; dropoff: string | null; group: string | null; ride_date: string | null; ride_time: string | null
  repeats: string | null; priority: string | null; conditions: string | null; seats: number | null; price: string | number | null
  source_url: string | null; geo_status: string | null; noseat: boolean; has_wa: boolean; message: string | null
  fits: {
    ref: string; name: string | null; platform: Platform; a: string | null; b: string | null
    ride_date: string | null; ride_time: string | null; seats: number | null; kind: 'same' | 'other_day' | 'close'
  }[]
}
export interface PersonRow {
  ref: string; name: string | null; posts: number; asked: number; offered: number; a: string | null; b: string | null; last_ts: string
}
export interface People { rows: PersonRow[]; total: number }
export interface Person {
  ref: string; name: string | null; role: Role; platform: Platform; first_ts: string; last_ts: string
  posts30: number; asked30: number; offered30: number
  top: { a: string | null; b: string | null; trips: number } | null
  usual: { dows: number[]; hour: number | null; seats: number | null; price: string | number | null } | null
  groups: string[]
  posts: { ref: string; ts: string; role: Role; a: string | null; b: string | null; message: string | null }[]
  has_wa: boolean
}
export interface Lists {
  trips: { name: string | null; a: string | null; b: string | null; date: string | null; time: string | null; seats: number | null; status: string | null; created_at: string }[]
  bookings: { name: string | null; a: string | null; b: string | null; status: string | null; created_at: string }[]
  telegram: { name: string | null; username: string | null; linked: boolean; created_at: string }[]
}
export interface SearchData {
  routes: { a: string; b: string; riders: number; drivers: number; short: number }[]; routes_total: number
  people: { ref: string; name: string | null; posts: number; asked: number; offered: number; top_b: string | null }[]; people_total: number
  groups: { name: string; posts: number }[]; groups_total: number
  posts: { ref: string; ts: string; name: string | null; role: Role; a: string | null; b: string | null; message: string | null }[]; posts_total: number
}
export interface Sources {
  whatsapp: { last_ts: string | null; today: number; late: boolean; groups: number; nolocation: number }
  facebook: { last_ts: string | null; last_run: string | null; today: number; late: boolean; repeats: number; next_run: string | null }
  poparide: { last_ts: string | null; last_run: string | null; today: number; late: boolean; next_run: string | null; note: string | null }
  bot: { last_ts: string | null; today: number }
  cache: { updated_at: string | null }
  outside: { today: number }
}
export interface Alerts {
  settings: {
    short: { on: boolean; value: number }; quiet: { on: boolean }; offday: { on: boolean; value: number }
    morning: { on: boolean }; newroute: { on: boolean; value: number }; quiet_from: number; quiet_to: number
  }
  device_on: boolean
  recent: { title: string; body: string; created_at: string }[]
}
export type AlertKey = 'short' | 'quiet' | 'offday' | 'morning' | 'newroute'

export type Backend = (fn: string, args: Record<string, unknown>) => Promise<unknown>

const realBackend: Backend = async (fn, args) => {
  const { data, error } = await supabase.rpc(fn, args)
  if (error) throw new Error(error.message)
  return data
}

// Sample data only exists in the dev server; the production build drops this branch and the file.
let mock: Promise<Backend> | null = null
if (import.meta.env.DEV && new URLSearchParams(location.search).get('mock') === '1') {
  mock = import('../dev/mock').then((m) => m.mockBackend)
}
const backend: Backend = async (fn, args) => (await (mock ?? Promise.resolve(realBackend)))(fn, args)

export function getPass(): string | null {
  try { return sessionStorage.getItem('hq_pass') } catch { return null }
}
export function setPass(p: string | null) {
  try { p === null ? sessionStorage.removeItem('hq_pass') : sessionStorage.setItem('hq_pass', p) } catch { /* storage unavailable */ }
}

const isAuthError = (e: unknown) => /unauthorized|forbidden/i.test((e as Error)?.message ?? '')

/** Retry a slow or flaky call (3 tries). A wrong passphrase is never retried. */
export async function withRetry<T>(fn: () => Promise<T>, tries = 3, delayMs = 700): Promise<T> {
  for (let i = 1; ; i++) {
    try { return await fn() }
    catch (e) {
      if (i >= tries || isAuthError(e)) throw e
      await new Promise((r) => setTimeout(r, delayMs * i))
    }
  }
}

const RAW_KEYS = /^(url|ref|source_url|link|day|ts|last_ts|first_ts|created_at|ride_date|date|last_run|next_run|updated_at)$/
function sanitize(v: unknown, key = ''): unknown {
  if (typeof v === 'string') return RAW_KEYS.test(key) ? v : maskPhone(v)
  if (Array.isArray(v)) return v.map((x) => sanitize(x, key))
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, sanitize(x, k)]))
  return v
}

async function call<T>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  return withRetry(async () => {
    try { return sanitize(await backend(fn, { ...args, p_pass: getPass() })) as T }
    catch (e) {
      if (isAuthError(e)) { setPass(null); window.dispatchEvent(new Event('hq-unauthorized')) }
      throw e
    }
  })
}

const common = (q: Query) => ({ ...utcRange(q.start, q.end), p_platforms: q.platforms.length ? q.platforms : null, p_area: q.area })

export async function checkPass(pass: string): Promise<boolean> {
  return (await backend('hq_check', { p_pass: pass })) === true
}
export const fetchNow = (day: string, platforms: Platform[], area: Area) =>
  call<NowData>('hq2_now', { p_day: day, p_platforms: platforms.length ? platforms : null, p_area: area })
export const fetchSummary = (q: Query) => call<Summary>('hq2_summary', common(q))
export const fetchRoutes = (q: Query) => call<RoutesData>('hq2_routes', common(q))
export const fetchRoute = (a: string, b: string, q: Query) => call<RouteDetail>('hq2_route', { p_a: a, p_b: b, ...common(q) })
export interface FeedArgs { role: Role | null; only: Only[]; leaves: Leaves | null; search: string; limit: number }
export const fetchFeed = (q: Query, f: FeedArgs) =>
  call<Feed>('hq2_feed', {
    ...common(q), p_role: f.role, p_only: f.only.length ? f.only : null, p_leaves: f.leaves,
    p_search: f.search || null, p_limit: f.limit, p_offset: 0,
  })
export const fetchRide = (ref: string) => call<Ride>('hq2_ride', { p_ref: ref })
export const fetchPeople = (q: Query, role: Role | null, quiet: boolean) =>
  call<People>('hq2_people', { ...utcRange(q.start, q.end), p_role: role, p_quiet: quiet, p_area: q.area, p_search: null, p_limit: 50 })
export const fetchPerson = (ref: string) => call<Person>('hq2_person', { p_ref: ref })
export const fetchWa = (ref: string) => call<{ url: string | null }>('hq2_wa', { p_ref: ref })
export const fetchLists = (start: string, end: string) => call<Lists>('hq2_lists', utcRange(start, end))
export const fetchSearch = (term: string, area: Area) => call<SearchData>('hq2_search', { p_q: term, p_area: area })
export const fetchSources = () => call<Sources>('hq2_sources')
export const fetchCalendar = (start: string, end: string, platforms: Platform[], area: Area) =>
  call<{ day: string; n: number }[]>('hq2_calendar', { p_start: start, p_end: end, p_platforms: platforms.length ? platforms : null, p_area: area })
export const fetchAlerts = (endpoint: string | null) => call<Alerts>('hq2_alerts_get', { p_endpoint: endpoint })
export const saveAlert = (key: AlertKey, on: boolean, value: number | null) =>
  call<Alerts>('hq2_alerts_set', { p_key: key, p_on: on, p_value: value })
export const saveDevice = (endpoint: string, p256dh: string, auth: string, on: boolean) =>
  call<{ ok: boolean }>('hq2_alerts_device', { p_endpoint: endpoint, p_p256dh: p256dh, p_auth: auth, p_on: on })
