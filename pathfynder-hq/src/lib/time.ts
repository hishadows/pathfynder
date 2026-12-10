import { formatInTimeZone, fromZonedTime } from 'date-fns-tz'

export const TZ = 'America/Toronto'

export function torontoToday(): string {
  return formatInTimeZone(new Date(), TZ, 'yyyy-MM-dd')
}

export function torontoDaysAgo(n: number): string {
  const d = new Date()
  d.setUTCDate(d.getUTCDate() - n)
  return formatInTimeZone(d, TZ, 'yyyy-MM-dd')
}

export function torontoRangeToUtc(startDay: string, endDay: string): { startUtc: string; endUtc: string } {
  const startUtc = fromZonedTime(`${startDay}T00:00:00`, TZ).toISOString()
  const end = new Date(`${endDay}T00:00:00`)
  end.setUTCDate(end.getUTCDate() + 1)
  const endDayPlus = end.toISOString().slice(0, 10)
  const endUtc = fromZonedTime(`${endDayPlus}T00:00:00`, TZ).toISOString()
  return { startUtc, endUtc }
}

export function fmtMsgTime(iso: string | null): string {
  if (!iso) return '—'
  return formatInTimeZone(new Date(iso), TZ, 'MMM d, h:mm a')
}

export function fmtClock(iso: string | null): string {
  if (!iso) return '—'
  return formatInTimeZone(new Date(iso), TZ, 'h:mm:ss a')
}

export function fmtRideTime(t: string | null): string {
  if (!t) return '—'
  const m = t.match(/^(\d{2}):(\d{2})/)
  return m ? `${m[1]}:${m[2]}` : t
}

export function nowInToronto(): string {
  return formatInTimeZone(new Date(), TZ, 'EEE, MMM d • h:mm:ss a')
}

// ── Day-string helpers (yyyy-MM-dd Toronto days; pure calendar math on UTC) ──
export function addDays(day: string, n: number): string {
  const d = new Date(`${day}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

/** Inclusive number of days in [start, end]. */
export function dayCount(start: string, end: string): number {
  return Math.round((Date.parse(`${end}T00:00:00Z`) - Date.parse(`${start}T00:00:00Z`)) / 86400000) + 1
}

/** Same-length range ending the day before `start`. */
export function prevRange(start: string, end: string): { start: string; end: string } {
  const n = dayCount(start, end)
  return { start: addDays(start, -n), end: addDays(start, -1) }
}

export function fmtDayShort(day: string): string {
  return new Date(`${day}T12:00:00Z`).toLocaleDateString('en-CA', { month: 'short', day: 'numeric', timeZone: 'UTC' })
}

/** One entry per day in [start, end]; days with no messages become zeros. */
export function fillDays<T extends { day: string }>(start: string, end: string, rows: T[], zero: Omit<T, 'day'>): T[] {
  const by = new Map(rows.map((r) => [r.day, r]))
  const out: T[] = []
  for (let i = 0, n = dayCount(start, end); i < n; i++) {
    const day = addDays(start, i)
    out.push(by.get(day) ?? ({ day, ...zero } as T))
  }
  return out
}
