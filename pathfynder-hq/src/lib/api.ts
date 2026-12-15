import { supabase } from './supabase'
import { torontoRangeToUtc } from './time'
import { platformsArg, type Platform } from './platforms'

export interface FeedRow {
  id: number
  type: string | null
  original_message: string | null
  sender_name: string | null
  sender_number: number | null
  pickup_label: string | null
  dropoff_label: string | null
  ride_time: string | null
  ride_date: string | null
  additional_conditions: string | null
  group_name: string | null
  msg_ts: string | null
  ride_frequency: string | null
  important_ride: string | null
  geo_status: string | null
  pickup_lat: number | null
  pickup_lng: number | null
  dropoff_lat: number | null
  dropoff_lng: number | null
  total_count: number
  platform: Platform
  source_url: string | null
  price: string | null
  seats: number | null
}

export type FeedType = 'all' | 'passenger' | 'driver'

function getPass(): string | null {
  try { return sessionStorage.getItem('hq_pass') } catch { return null }
}

/** Gated RPC failed the server-side passphrase check: drop the stored pass and send the user back to the gate. */
function handleUnauthorized(error: { message?: string }) {
  if (/unauthorized|forbidden/i.test(error?.message ?? '')) {
    try { sessionStorage.removeItem('hq_pass') } catch { /* ignore */ }
    window.dispatchEvent(new Event('hq-unauthorized'))
  }
}

/** Retry a flaky/slow call (e.g. a 3s anon statement_timeout 500). Auth errors are never retried. */
export async function withRetry<T>(fn: () => Promise<T>, tries = 2, delayMs = 800): Promise<T> {
  let last: unknown
  for (let i = 0; i <= tries; i++) {
    try { return await fn() }
    catch (e: any) {
      last = e
      if (/unauthorized|forbidden/i.test(e?.message ?? '')) throw e
      if (i < tries) await new Promise((r) => setTimeout(r, delayMs * (i + 1)))
    }
  }
  throw last
}

const typeArg = (t: FeedType): string | null =>
  t === 'passenger' ? 'passenger' : t === 'driver' ? 'Driver' : null

/** Paginated feed for a Toronto day-range. */
export async function fetchFeed(opts: {
  startDay: string
  endDay: string
  type: FeedType
  search: string
  limit: number
  offset: number
  platforms: Platform[]
}): Promise<{ rows: FeedRow[]; total: number }> {
  const { startUtc, endUtc } = torontoRangeToUtc(opts.startDay, opts.endDay)
  const { data, error } = await supabase.rpc('get_feed_v2', {
    p_start: startUtc,
    p_end: endUtc,
    p_type: typeArg(opts.type),
    p_search: opts.search || null,
    p_limit: opts.limit,
    p_offset: opts.offset,
    p_pass: getPass(),
    p_platforms: platformsArg(opts.platforms),
  })
  if (error) { handleUnauthorized(error); throw error }
  const rows = (data ?? []) as FeedRow[]
  return { rows, total: rows.length ? Number(rows[0].total_count) : 0 }
}

export interface PowerUser {
  sender_number: number | null
  sender_name: string | null
  msg_count: number
  passenger_count: number
  driver_count: number
  last_seen: string | null
  top_pickup: string | null
  top_dropoff: string | null
}

/** Top senders by message count for a Toronto day-range, split by role. */
export async function fetchPowerUsers(
  startDay: string, endDay: string, type: FeedType, limit: number,
): Promise<PowerUser[]> {
  return withRetry(async () => {
    const { startUtc, endUtc } = torontoRangeToUtc(startDay, endDay)
    const { data, error } = await supabase.rpc('get_power_users', {
      p_start: startUtc,
      p_end: endUtc,
      p_type: typeArg(type),
      p_limit: limit,
      p_pass: getPass(),
    })
    if (error) { handleUnauthorized(error); throw error }
    return (data ?? []).map((d: any) => ({
      sender_number: d.sender_number,
      sender_name: d.sender_name,
      msg_count: Number(d.msg_count),
      passenger_count: Number(d.passenger_count),
      driver_count: Number(d.driver_count),
      last_seen: d.last_seen,
      top_pickup: d.top_pickup,
      top_dropoff: d.top_dropoff,
    }))
  })
}

// ── dashboard_data (passphrase-checked; phones already masked server-side) ──
export interface DashRide {
  driver_name: string | null
  ride_status: string | null
  pickup_label: string | null
  dropoff_label: string | null
  departure_time: string | null
  dates: string | null
  available_seats: number | null
  platform: string | null
}
export interface DashBooking {
  passenger_name_web: string | null
  passenger_name: string | null
  pickup_label: string | null
  dropoff_label: string | null
  status: string | null
}
export interface DashTgUser {
  name: string | null
  telegram_username: string | null
  whatsapp_masked: string | null
  created_at: string | null
}
export interface DashCounts { total: number; week: number; geo: number; passengers: number; drivers: number }
export interface DashboardData {
  rides: DashRide[]
  bookings: DashBooking[]
  tg_users: DashTgUser[]
  counts: DashCounts | null
}

export async function fetchDashboardData(startDay: string, endDay: string): Promise<DashboardData> {
  return withRetry(async () => {
    const { startUtc, endUtc } = torontoRangeToUtc(startDay, endDay)
    const { data, error } = await supabase.rpc('dashboard_data', { p_pass: getPass(), p_start: startUtc, p_end: endUtc })
    if (error) { handleUnauthorized(error); throw error }
    const d = (data ?? {}) as any
    return {
      rides: d.rides ?? [],
      bookings: d.bookings ?? [],
      tg_users: d.tg_users ?? [],
      counts: d.counts ?? null,
    }
  })
}

// ── hq_insights_v2 (passphrase-checked): hourly/weekday/daily series, cities, routes, unmet demand, totals, by platform ──
export interface InsightsTotals {
  total: number; passengers: number; drivers: number
  unique_passengers: number; unique_drivers: number
  urgent: number; airport: number; daily: number; groups: number
}
export interface DailyRow {
  day: string; passengers: number; drivers: number; unique_senders: number
  whatsapp: number; facebook: number; poparide: number
}
export const DAILY_ZERO = { passengers: 0, drivers: 0, unique_senders: 0, whatsapp: 0, facebook: 0, poparide: 0 }
export interface PlatformRow { platform: Platform; total: number; passengers: number; drivers: number }
export interface InsightsRoute { pickup: string; dropoff: string; passengers: number; drivers: number }
export interface InsightsData {
  hourly: { hour: number; passengers: number; drivers: number }[]
  weekday: { dow: number; passengers: number; drivers: number }[]
  daily: DailyRow[]
  top_pickups: { city: string; n: number }[]
  top_dropoffs: { city: string; n: number }[]
  routes: InsightsRoute[]
  unmet: InsightsRoute[]
  totals: InsightsTotals
  platform: { driver_trips: number; bookings: number; tg_users: number }
  by_platform: PlatformRow[]
  top_groups: { group_name: string; n: number }[]
}

export async function fetchInsights(startDay: string, endDay: string, platforms: Platform[]): Promise<InsightsData> {
  return withRetry(async () => {
    const { startUtc, endUtc } = torontoRangeToUtc(startDay, endDay)
    const { data, error } = await supabase.rpc('hq_insights_v2', { p_start: startUtc, p_end: endUtc, p_pass: getPass(), p_platforms: platformsArg(platforms) })
    if (error) { handleUnauthorized(error); throw error }
    const d = (data ?? {}) as any
    return {
      hourly: d.hourly ?? [], weekday: d.weekday ?? [], daily: d.daily ?? [],
      top_pickups: d.top_pickups ?? [], top_dropoffs: d.top_dropoffs ?? [],
      routes: d.routes ?? [], unmet: d.unmet ?? [],
      totals: d.totals ?? { total: 0, passengers: 0, drivers: 0, unique_passengers: 0, unique_drivers: 0, urgent: 0, airport: 0, daily: 0, groups: 0 },
      platform: d.platform ?? { driver_trips: 0, bookings: 0, tg_users: 0 },
      by_platform: d.by_platform ?? [], top_groups: d.top_groups ?? [],
    } as InsightsData
  })
}

// ── hq_timeline (passphrase-checked): one row per request for a Toronto day; no phone, no message text ──
export interface TimelineRow {
  id: number
  type: string | null
  msg_ts: string
  platform: Platform
  sender_name: string | null
  pickup_label: string | null
  dropoff_label: string | null
  group_name: string | null
}

export async function fetchTimeline(day: string, platforms: Platform[]): Promise<TimelineRow[]> {
  return withRetry(async () => {
    const { startUtc, endUtc } = torontoRangeToUtc(day, day)
    const { data, error } = await supabase.rpc('hq_timeline', { p_start: startUtc, p_end: endUtc, p_pass: getPass(), p_platforms: platformsArg(platforms) })
    if (error) { handleUnauthorized(error); throw error }
    return (data ?? []) as TimelineRow[]
  })
}
