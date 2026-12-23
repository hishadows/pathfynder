import { formatInTimeZone, fromZonedTime } from 'date-fns-tz'

export const TZ = 'America/Toronto'
export const FIRST_DAY = '2026-06-05' // earliest post in the data

export const todayStr = () => formatInTimeZone(new Date(), TZ, 'yyyy-MM-dd')

export function addDays(day: string, n: number): string {
  const d = new Date(`${day}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

export const dayCount = (start: string, end: string) =>
  Math.round((Date.parse(`${end}T00:00:00Z`) - Date.parse(`${start}T00:00:00Z`)) / 86400000) + 1

export const daysBetween = (start: string, end: string) =>
  Array.from({ length: Math.max(0, dayCount(start, end)) }, (_, i) => addDays(start, i))

/** UTC instants for Toronto midnights; the end is exclusive. */
export const utcRange = (start: string, end: string) => ({
  p_start: fromZonedTime(`${start}T00:00:00`, TZ).toISOString(),
  p_end: fromZonedTime(`${addDays(end, 1)}T00:00:00`, TZ).toISOString(),
})

const fmtDayWith = (day: string, o: Intl.DateTimeFormatOptions) =>
  new Date(`${day}T12:00:00Z`).toLocaleDateString('en-US', { ...o, timeZone: 'UTC' })

export const fmtDay = (day: string) => fmtDayWith(day, { month: 'short', day: 'numeric' })
export const fmtDayLong = (day: string) => fmtDayWith(day, { weekday: 'short', month: 'short', day: 'numeric' })
export const fmtMonth = (day: string) => fmtDayWith(day, { month: 'long', year: 'numeric' })
export const weekdayShort = (day: string) => fmtDayWith(day, { weekday: 'short' })
export const weekdayLong = (day: string) => fmtDayWith(day, { weekday: 'long' })
/** 0 = Sunday. */
export const dowOf = (day: string) => new Date(`${day}T12:00:00Z`).getUTCDay()

export const fmtTime = (ts: string | number | Date) => formatInTimeZone(new Date(ts), TZ, 'h:mm a')
export const fmtTimeSec = (ts: string | number | Date) => formatInTimeZone(new Date(ts), TZ, 'h:mm:ss a')
export const dayOfTs = (ts: string) => formatInTimeZone(new Date(ts), TZ, 'yyyy-MM-dd')
export const hourOfTs = (ts: string) => Number(formatInTimeZone(new Date(ts), TZ, 'H'))

export const hourLabel = (h: number) => `${h % 12 || 12} ${h % 24 < 12 ? 'AM' : 'PM'}`
/** "3 to 4 PM", "11 AM to 1 PM" */
export function hourSpan(from: number, to: number) {
  const same = from % 24 < 12 === to % 24 < 12
  return `${same ? from % 12 || 12 : hourLabel(from)} to ${hourLabel(to)}`
}

export function relDay(day: string): string {
  const t = todayStr()
  if (day === t) return 'Today'
  if (day === addDays(t, 1)) return 'Tomorrow'
  return fmtDay(day)
}

/** "Today, 4:12 PM" */
export const fmtStamp = (ts: string) => `${relDay(dayOfTs(ts))}, ${fmtTime(ts)}`
/** Time today, otherwise the day. */
export const fmtSeen = (ts: string) => (dayOfTs(ts) === todayStr() ? fmtTime(ts) : fmtDay(dayOfTs(ts)))

export function fmtClockTime(t: string | null | undefined): string {
  const m = /^(\d{1,2}):(\d{2})/.exec(t ?? '')
  if (!m) return t ?? ''
  const h = Number(m[1])
  return `${h % 12 || 12}:${m[2]} ${h < 12 ? 'AM' : 'PM'}`
}

/** Ride date and time as the backend gives them; either can be missing. */
export function fmtRideWhen(date: string | null | undefined, time: string | null | undefined): string {
  const d = date ? (/^\d{4}-\d{2}-\d{2}/.test(date) ? relDay(date.slice(0, 10)) : date) : ''
  return [d, fmtClockTime(time)].filter(Boolean).join(', ')
}

export function fmtDuration(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000))
  if (s < 60) return `${s} s`
  if (s < 3600) return `${Math.floor(s / 60)} m ${s % 60} s`
  return `${Math.floor(s / 3600)} h ${Math.floor((s % 3600) / 60)} min`
}

export function fmtQuiet(ts: string): string {
  const min = Math.max(0, Math.floor((Date.now() - Date.parse(ts)) / 60000))
  if (min >= 48 * 60) return `${Math.floor(min / 1440)} days`
  return min < 60 ? `${min} min` : `${Math.floor(min / 60)} h ${min % 60} min`
}

export function fmtAgo(ts: string): string {
  const min = Math.max(0, Math.floor((Date.now() - Date.parse(ts)) / 60000))
  if (min < 60) return `${min} min ago`
  if (min < 1440) return `${Math.floor(min / 60)} h ago`
  return fmtDay(dayOfTs(ts))
}

/** Seconds since midnight in Toronto. */
export function torontoSec(): number {
  const [h, m, s] = formatInTimeZone(new Date(), TZ, 'H:m:s').split(':').map(Number)
  return h * 3600 + m * 60 + s
}
