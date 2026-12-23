// Sample data for the dev server only (?mock=1). Never part of the production build.
// ?state=quiet | error | loading | empty switches the situation being shown.
import type {
  Alerts, Backend, FeedRow, NowData, Platform, Role, RouteDetail, RouteRow, Summary,
} from '../lib/api'
import { addDays, dayCount, daysBetween, dayOfTs, dowOf, todayStr } from '../lib/time'

const state = new URLSearchParams(location.search).get('state') ?? ''
const calm = () => state === 'quiet'
const empty = () => state === 'empty'

const at = (day: string, hm: string) => new Date(`${day}T${hm}-05:00`).toISOString()
const ago = (min: number) => new Date(Date.now() - min * 60000).toISOString()

// ---- routes: a, b, riders, drivers, seats, short, prev riders
const ROUTES: [string, string, number, number, number, number, number][] = [
  ['Brampton', 'Niagara Falls', 31, 3, 9, 22, 19],
  ['Brampton', 'Windsor', 22, 2, 6, 16, 18],
  ['Toronto', 'Kingston', 17, 1, 3, 14, 12],
  ['Scarborough', 'Montreal', 13, 0, 0, 13, 14],
  ['Mississauga', 'Ottawa', 14, 2, 6, 8, 11],
  ['Toronto', 'London', 19, 5, 15, 4, 20],
  ['Waterloo', 'Toronto', 12, 3, 9, 3, 10],
  ['Toronto', 'Ottawa', 28, 9, 27, 1, 24],
  ['Toronto', 'Montreal', 16, 6, 18, 0, 15],
  ['Brampton', 'Toronto', 11, 6, 20, 0, 9],
  ['Hamilton', 'Toronto', 8, 4, 12, 0, 6],
  ['Kitchener', 'Brampton', 6, 2, 7, 0, 0],
]
const routeRows = (): RouteRow[] => (empty() ? [] : ROUTES.map(([a, b, riders, drivers, seats, short, prev]) => ({
  a, b, riders, drivers, seats: calm() ? Math.max(seats, riders) : seats, short: calm() ? 0 : short, prev_riders: prev,
  busy_from: 15, busy_to: 19, is_new: prev === 0,
})))

// ---- people and posts
const NAMES = ['Harleen K.', 'Arjun S.', 'Ravi B.', 'Ella O.', 'Neha V.', 'Tom M.', 'Dev P.', 'Maya R.', 'Omar S.', 'Lucie B.', 'Jas G.', 'Tara N.']
const GROUPS = ['Brampton to Niagara Rides', 'GTA Carpool Ontario', 'Toronto Ottawa Montreal Rideshare', 'Windsor Ride Share', 'Kingston Students Rides']

type Seed = [string, Role, Platform, number, string, string, string, string]
// hh:mm posted, role, platform, name, from, to, ride day offset + time
const SEEDS: Seed[] = [
  ['16:37:40', 'rider', 'whatsapp', 0, 'Brampton', 'Niagara Falls', '0 18:00', 'Need 1 seat from Brampton to Niagara Falls today around 6 PM. Near Queen and Main. Please message.'],
  ['16:36:05', 'driver', 'whatsapp', 1, 'Toronto', 'Ottawa', '1 09:00', 'Driving Toronto to Ottawa tomorrow 9 AM. 3 seats, $40 each. Pickup at Union or Scarborough Town Centre.'],
  ['16:33:12', 'rider', 'facebook', 2, 'Brampton', 'Windsor', '1 14:00', 'Looking for a ride Brampton to Windsor tomorrow afternoon, 2 people with small bags.'],
  ['16:29:50', 'rider', 'whatsapp', 3, 'Toronto', 'Kingston', '0 19:30', 'URGENT need ride Toronto to Kingston tonight, can leave from Fairview Mall.'],
  ['16:21:03', 'driver', 'poparide', 4, 'Mississauga', 'Ottawa', '2 08:00', 'Leaving Square One at 8. Two seats, one bag each.'],
  ['16:12:44', 'rider', 'whatsapp', 5, 'Scarborough', 'Montreal', '0 20:00', 'Anyone going Scarborough to Montreal this evening? One seat needed.'],
  ['15:58:20', 'rider', 'whatsapp', 6, 'Brampton', 'Niagara Falls', '0 17:30', 'Need a ride to Niagara Falls from Brampton after 5.'],
  ['15:47:09', 'driver', 'whatsapp', 7, 'Brampton', 'Toronto', '0 17:00', 'Going downtown at 5, 2 seats free. Daily on weekdays.'],
  ['15:31:55', 'rider', 'facebook', 8, 'Toronto', 'London', '3 10:00', 'Need 1 seat Toronto to London on Saturday morning.'],
  ['15:12:30', 'rider', 'whatsapp', 9, 'Toronto', 'Ottawa', '1 07:00', 'Ride needed to Ottawa airport tomorrow early.'],
  ['14:55:00', 'driver', 'whatsapp', 10, 'Brampton', 'Windsor', '1 15:00', 'Brampton to Windsor tomorrow 3 PM, 3 seats, $50.'],
  ['14:40:18', 'other', 'whatsapp', 11, '', '', '', 'Please share this group with friends who travel often.'],
]

function feedRows(day: string): FeedRow[] {
  return SEEDS.map(([hm, role, platform, who, a, b, leaves], i) => {
    const [off, time] = leaves ? leaves.split(' ') : ['', '']
    return {
      ref: `${platform[0]}:${100 + i}`, ts: at(day, hm), platform, role, name: NAMES[who], a: a || null, b: b || null,
      group: platform === 'whatsapp' ? GROUPS[i % GROUPS.length] : null,
      ride_date: off ? addDays(day, Number(off)) : null, ride_time: time || null,
      urgent: i === 3, airport: i === 9, daily: i === 7, nolocation: !a,
      seats: role === 'driver' ? (i === 4 ? 2 : 3) : 1, price: role === 'driver' ? (i === 10 ? 50 : 40) : null,
    }
  })
}

const shortKeys = () => new Set(routeRows().filter((r) => r.short > 0).map((r) => `${r.a}>${r.b}`))
const isNoSeat = (r: FeedRow) => r.role === 'rider' && shortKeys().has(`${r.a}>${r.b}`)

function feed(p: Record<string, unknown>) {
  const all = empty() ? [] : feedRows(todayStr())
  const platforms = p.p_platforms as Platform[] | null
  const search = String(p.p_search ?? '').toLowerCase()
  const leaves = p.p_leaves as string | null
  const base = all.filter((r) => (!platforms || platforms.includes(r.platform))
    && (!search || [r.name, r.group, r.a, r.b, SEEDS[Number(r.ref.slice(2)) - 100][7]].join(' ').toLowerCase().includes(search))
    && (!leaves || (r.ride_date !== null && (leaves === 'today' ? r.ride_date === todayStr()
      : leaves === 'tomorrow' ? r.ride_date === addDays(todayStr(), 1) : [6, 0].includes(dowOf(r.ride_date))))))
  const only = (p.p_only as string[] | null) ?? []
  const test: Record<string, (r: FeedRow) => boolean> = {
    noseat: isNoSeat, urgent: (r) => r.urgent, airport: (r) => r.airport, daily: (r) => r.daily, nolocation: (r) => r.nolocation,
  }
  const rows = base.filter((r) => (!p.p_role || r.role === p.p_role) && only.every((k) => test[k](r)))
  const filtered = Boolean(p.p_role || only.length || search || leaves || platforms)
  const scale = (n: number, real: number) => (filtered ? real : n)
  return {
    total: filtered ? rows.length : all.length ? 444 : 0,
    counts: {
      all: scale(444, base.length), rider: scale(326, base.filter((r) => r.role === 'rider').length),
      driver: scale(118, base.filter((r) => r.role === 'driver').length), noseat: scale(95, base.filter(isNoSeat).length),
      urgent: scale(12, base.filter(test.urgent).length), airport: scale(31, base.filter(test.airport).length),
      daily: scale(18, base.filter(test.daily).length), nolocation: scale(9, base.filter(test.nolocation).length),
    },
    rows: rows.slice(0, Number(p.p_limit ?? 40)),
  }
}

// ---- now
const SHAPE = [4, 3, 2, 2, 4, 9, 18, 27, 32, 30, 28, 29, 34, 30, 33, 39, 46, 52, 48, 42, 34, 26, 19, 12]
/** Scales the shape so the hours up to the cut add to `now` and the whole day to `full`. */
function spread(now: number, full: number, nowH: number, wobble: number) {
  const w = SHAPE.map((v, i) => v * (1 + wobble * Math.sin(i * 1.7)))
  const part = (i: number) => Math.max(0, Math.min(1, nowH - i))
  const before = w.reduce((s, v, i) => s + v * part(i), 0)
  const after = w.reduce((s, v, i) => s + v * (1 - part(i)), 0)
  const out = w.map((v, i) => (v * part(i) * now) / (before || 1) + (v * (1 - part(i)) * (full - now)) / (after || 1))
  return out.map((v) => Math.max(0, Math.round(v * 10) / 10))
}
/** Whole numbers that add up exactly. */
function whole(values: number[], total: number) {
  const out = values.map(Math.floor)
  let left = total - out.reduce((s, v) => s + v, 0)
  for (let i = out.length - 1; left > 0 && i >= 0; i--) if (values[i] > 0) { out[i]++; left-- }
  return out
}

const nowSec = () => {
  const [h, m, s] = new Date().toLocaleTimeString('en-GB', { timeZone: 'America/Toronto', hour12: false }).split(':').map(Number)
  return h * 3600 + m * 60 + s
}

const SOURCE_TOTALS: [Platform, number, number][] = [['whatsapp', 365, 0], ['facebook', 38, 318], ['poparide', 41, 93]]
function lastPost(platform: Platform) {
  const day = todayStr()
  if (platform === 'whatsapp') return ago(0.3)
  if (platform === 'facebook') return calm() ? ago(40) : at(day, '11:20:00')
  return at(day, '15:05:00')
}

function now(p: Record<string, unknown>): NowData {
  const day = String(p.p_day)
  const isToday = day === todayStr()
  const sec = isToday ? nowSec() : 86400
  const h = sec / 3600
  const chosen = (p.p_platforms as Platform[] | null) ?? SOURCE_TOTALS.map((s) => s[0])
  const picked = SOURCE_TOTALS.filter((s) => chosen.includes(s[0]))
  const share = empty() ? 0 : picked.reduce((s, x) => s + x[1], 0) / 444
  const n = (v: number) => Math.round(v * share)
  const total = isToday ? n(444) : n(603 - dowOf(day) * 7)
  const riders = Math.round(total * (326 / 444))
  const todayH = whole(spread(total, total, h, 0.12), total)
  const usualH = spread(n(393), n(603), h, 0)
  const yH = whole(spread(n(425), n(618), h, -0.1), n(618))
  return {
    day, is_today: isToday, now_sec: sec, compared: ['whatsapp', 'facebook'],
    today: { total, riders, drivers: total - riders },
    yesterday: { total: n(425), riders: n(309), drivers: n(116), full: n(618) },
    usual: { total: n(393), riders: n(281), drivers: n(112), full: n(603) },
    hours: usualH.map((u, i) => {
      const r = Math.round(todayH[i] * 0.73)
      return { h: i, riders: r, drivers: todayH[i] - r, usual: u, yesterday: yH[i] }
    }),
    short: calm() || empty()
      ? { now: 0, yesterday: n(71), routes: 0, route_riders: n(233), seats: n(380) }
      : { now: n(95), yesterday: n(78), routes: 21, route_riders: n(233), seats: n(354) },
    hq: empty() ? { trips: 0, bookings: 0, telegram: 0, trips_y: 0, bookings_y: 0, telegram_y: 0 }
      : { trips: 6, bookings: 9, telegram: 4, trips_y: 4, bookings_y: 11, telegram_y: 2 },
    platforms: SOURCE_TOTALS.map(([platform, count]) => ({
      platform, total: empty() ? 0 : count, last_ts: lastPost(platform), late: platform === 'facebook' && !calm(),
    })),
  }
}

// ---- summary
const range = (p: Record<string, unknown>) => {
  const start = dayOfTs(String(p.p_start))
  const end = addDays(dayOfTs(String(p.p_end)), -1)
  return { start, end, n: Math.max(1, dayCount(start, end)) }
}

function summary(p: Record<string, unknown>): Summary {
  const { start, end, n } = range(p)
  const older = end < todayStr()
  const days = daysBetween(start, end).filter((d) => d <= todayStr())
  const daily = (empty() ? [] : days).map((day, i) => {
    const total = day === todayStr() ? 444 : Math.round((older ? 0.9 : 1) * (430 + [60, -40, -10, 0, 25, 90, 110][dowOf(day)] + 24 * Math.sin(i * 1.3)))
    const riders = Math.round(total * 0.73)
    const facebook = Math.round(total * 0.09), poparide = Math.round(total * 0.09)
    return { day, riders, drivers: total - riders, whatsapp: total - facebook - poparide, facebook, poparide }
  })
  const sum = (k: 'riders' | 'drivers' | 'whatsapp' | 'facebook' | 'poparide') => daily.reduce((s, d) => s + d[k], 0)
  const riders = sum('riders'), drivers = sum('drivers'), total = riders + drivers
  const share = total / (n * 500)
  const k = (v: number) => Math.round(v * n * share)
  const cities = (list: [string, number][]) => (empty() ? [] : list.map(([city, v]) => ({ city, n: k(v) })))
  return {
    totals: {
      total, riders, drivers, unique_riders: Math.round(riders * 0.42), unique_drivers: Math.round(drivers * 0.3),
      urgent: k(14), airport: k(33), daily: k(20), groups: 61, trips: k(5), bookings: k(8), telegram: k(3),
      short: k(96), route_riders: k(260), seats: k(360),
    },
    daily,
    hourly: SHAPE.map((v, h) => ({ h, riders: k(v * 0.55), drivers: k(v * 0.2) })),
    weekday: [0, 1, 2, 3, 4, 5, 6].map((dow) => {
      const same = daily.filter((d) => dowOf(d.day) === dow)
      return { dow, riders: same.reduce((s, d) => s + d.riders, 0), drivers: same.reduce((s, d) => s + d.drivers, 0), days: same.length }
    }),
    from: cities([['Toronto', 96], ['Brampton', 88], ['Mississauga', 41], ['Scarborough', 30], ['Waterloo', 19], ['Hamilton', 14], ['Kitchener', 11], ['London', 10], ['Ottawa', 9], ['Markham', 7], ['Guelph', 5], ['Barrie', 4]]),
    to: cities([['Toronto', 71], ['Ottawa', 52], ['Niagara Falls', 44], ['Windsor', 36], ['London', 31], ['Kingston', 28], ['Montreal', 27], ['Brampton', 24], ['Waterloo', 15], ['Hamilton', 12], ['Guelph', 8], ['Barrie', 6]]),
    groups: empty() ? [] : GROUPS.map((name, i) => ({ name, n: k(60 - i * 9) })),
    by_platform: empty() ? [] : (['whatsapp', 'facebook', 'poparide'] as Platform[]).map((platform) => ({
      platform, total: sum(platform), riders: Math.round(sum(platform) * 0.73), drivers: sum(platform) - Math.round(sum(platform) * 0.73),
    })),
  }
}

// ---- one route
function route(p: Record<string, unknown>): RouteDetail {
  const a = String(p.p_a), b = String(p.p_b)
  const r = routeRows().find((x) => x.a === a && x.b === b)
  const { end } = range(p)
  const riders = r?.riders ?? 0, drivers = r?.drivers ?? 0
  const day = todayStr()
  return {
    a, b, riders, drivers, seats: r?.seats ?? 0, short: r?.short ?? 0, prev_riders: r?.prev_riders ?? 0,
    days: daysBetween(addDays(end, -13), end).map((d, i) => ({
      day: d, riders: i === 13 ? riders : Math.round(riders * (0.45 + 0.3 * Math.abs(Math.sin(i * 1.9)))), drivers: i === 13 ? drivers : 2 + (i % 3),
    })),
    waiting: (r ? feedRows(day).filter((x) => x.role === 'rider') : []).slice(0, 6).map((x, i) => ({
      ref: x.ref, name: x.name, platform: x.platform, ride_date: i === 4 ? null : addDays(day, i % 2), ride_time: i === 3 ? null : `${17 + i % 3}:${i % 2 ? '30' : '00'}`, ts: x.ts,
    })),
    route_drivers: r ? [1, 7, 10, 4].map((who, i) => ({
      ref: `w:${200 + i}`, name: NAMES[who], platform: i === 3 ? 'poparide' as const : 'whatsapp' as const, trips: 9 - i * 2, last_ts: at(addDays(day, -i), '14:10:00'),
    })) : [],
    route_drivers_total: r ? 14 : 0,
    heat: [0, 1, 2, 3, 4, 5, 6].map((d) => [1, 4, 6, 9, 7].map((v, i) => (r ? Math.round(v * (d > 3 && d < 6 ? 2.4 : d === 6 ? 1.6 : 1) + (d + i) % 3) : 0))),
    price: r ? { median: 25, n: 38, source: 'Facebook and Poparide' } : null,
    back: r ? { riders: 9, drivers: 4 } : null,
    close: r ? [{ b: 'St. Catharines', drivers: 2 }, { b: 'Hamilton', drivers: 4 }] : [],
    groups: r ? [
      { name: GROUPS[0], drivers: 6, posts: 41, link: 'https://chat.whatsapp.com/sample-one' },
      { name: GROUPS[1], drivers: 4, posts: 30, link: 'https://chat.whatsapp.com/sample-two' },
      { name: GROUPS[3], drivers: 1, posts: 12, link: null },
    ] : [],
  }
}

// ---- ride, person, lists, search
function ride(ref: string) {
  const day = todayStr()
  const rows = feedRows(day)
  const r = rows.find((x) => x.ref === ref) ?? rows[0]
  const i = rows.indexOf(r)
  const fits = rows.filter((x) => x.role === (r.role === 'rider' ? 'driver' : 'rider') && x.a).slice(0, 3)
  return {
    ...r, pickup: r.a === 'Brampton' ? 'Queen St and Main St' : null, dropoff: null,
    repeats: r.daily ? 'Weekdays' : null, priority: r.urgent ? 'Urgent' : null, conditions: r.role === 'driver' ? 'One bag each' : null,
    source_url: r.platform === 'whatsapp' ? null : 'https://example.com/post', geo_status: 'ok', noseat: isNoSeat(r),
    has_wa: r.platform === 'whatsapp', message: SEEDS[i][7],
    fits: fits.map((f, k) => ({
      ref: f.ref, name: f.name, platform: f.platform, a: f.a, b: f.b, ride_date: f.ride_date, ride_time: f.ride_time, seats: f.seats,
      kind: (['same', 'other_day', 'close'] as const)[k],
    })),
  }
}

const PEOPLE = NAMES.slice(0, 10).map((name, i) => {
  const [a, b] = ROUTES[i % ROUTES.length]
  const posts = 64 - i * 5
  const asked = i % 3 === 1 ? Math.round(posts * 0.1) : Math.round(posts * 0.85)
  return { ref: `w:${300 + i}`, name, posts, asked, offered: posts - asked, a, b }
})

function people(p: Record<string, unknown>) {
  if (empty()) return { rows: [], total: 0 }
  const rows = PEOPLE.filter((x) => !p.p_role || (p.p_role === 'driver' ? x.offered > x.asked : x.asked >= x.offered))
    .map((x, i) => ({ ...x, last_ts: p.p_quiet ? at(addDays(todayStr(), -8 - i), '18:00:00') : at(addDays(todayStr(), -(i % 3)), `${String(16 - i).padStart(2, '0')}:05:00`) }))
  return { rows: p.p_quiet ? rows.slice(0, 4) : rows, total: p.p_quiet ? 4 : p.p_role ? rows.length * 41 : 412 }
}

function person(ref: string) {
  const who = PEOPLE.find((x) => x.ref === ref) ?? PEOPLE.find((x) => x.name === feedRows(todayStr()).find((r) => r.ref === ref)?.name) ?? PEOPLE[1]
  const role: Role = who.offered > who.asked ? 'driver' : 'rider'
  const day = todayStr()
  return {
    ref: who.ref, name: who.name, role, platform: 'whatsapp', first_ts: at('2026-07-12', '09:00:00'), last_ts: at(day, '16:05:00'),
    posts30: who.posts, asked30: who.asked, offered30: who.offered,
    top: { a: who.a, b: who.b, trips: 18 }, usual: { dows: [5, 0], hour: 17, seats: role === 'driver' ? 3 : 1, price: role === 'driver' ? 40 : null },
    groups: GROUPS.slice(0, 3),
    posts: [0, 2, 5, 9, 12].map((d, i) => ({
      ref: `w:${400 + i}`, ts: at(addDays(day, -d), '15:30:00'), role, a: who.a, b: who.b,
      message: role === 'driver' ? `Driving ${who.a} to ${who.b}, 3 seats available.` : `Need a ride from ${who.a} to ${who.b}.`,
    })),
    has_wa: true,
  }
}

function lists() {
  if (empty()) return { trips: [], bookings: [], telegram: [] }
  const day = todayStr()
  const made = (i: number) => at(addDays(day, -i), '13:20:00')
  return {
    trips: [0, 1, 7, 4, 10, 3].map((w, i) => ({ name: NAMES[w], a: ROUTES[i][0], b: ROUTES[i][1], date: addDays(day, i % 3), time: '17:00', seats: 3, status: i === 5 ? 'paused' : 'active', created_at: made(i) })),
    bookings: [0, 2, 3, 5, 8, 9].map((w, i) => ({ name: NAMES[w], a: ROUTES[i][0], b: ROUTES[i][1], status: i % 3 ? 'open' : 'matched', created_at: made(i) })),
    telegram: [4, 6, 9, 11].map((w, i) => ({ name: NAMES[w], username: i === 2 ? null : NAMES[w].split(' ')[0].toLowerCase() + '_rides', linked: i % 2 === 0, created_at: made(i) })),
  }
}

function search(term: string) {
  const q = term.toLowerCase()
  const has = (...v: (string | null)[]) => v.join(' ').toLowerCase().includes(q)
  const routes = routeRows().filter((r) => has(r.a, r.b))
  const found = PEOPLE.filter((x) => has(x.name, x.a, x.b))
  const groups = GROUPS.filter((g) => has(g))
  const posts = feedRows(todayStr()).map((r, i) => ({ ref: r.ref, ts: r.ts, name: r.name, role: r.role, a: r.a, b: r.b, message: SEEDS[i][7] }))
    .filter((r) => has(r.message, r.name, r.a, r.b))
  return {
    routes: routes.slice(0, 6).map(({ a, b, riders, drivers, short }) => ({ a, b, riders, drivers, short })), routes_total: routes.length,
    people: found.slice(0, 6).map((x) => ({ ref: x.ref, name: x.name, posts: x.posts, asked: x.asked, offered: x.offered, top_b: x.b })), people_total: found.length,
    groups: groups.slice(0, 5).map((name, i) => ({ name, posts: 90 - i * 14 })), groups_total: groups.length,
    posts: posts.slice(0, 8), posts_total: posts.length,
  }
}

function sources() {
  const day = todayStr()
  const lateFb = !calm()
  return {
    whatsapp: { last_ts: lastPost('whatsapp'), today: 365, late: false, groups: 61, nolocation: 9 },
    facebook: { last_ts: lastPost('facebook'), last_run: lateFb ? at(day, '06:10:00') : ago(40), today: 38, late: lateFb, repeats: 12, next_run: at(addDays(day, 1), '06:10:00') },
    poparide: { last_ts: lastPost('poparide'), last_run: at(day, '15:05:00'), today: 41, late: false, next_run: at(addDays(day, 1), '09:00:00'), note: null },
    bot: { last_ts: ago(3), today: 27 },
    cache: { updated_at: ago(2) },
    outside: { today: 14 },
  }
}

const alerts: Alerts = {
  settings: { short: { on: true, value: 20 }, quiet: { on: true }, offday: { on: true, value: 30 }, morning: { on: false }, newroute: { on: false, value: 5 }, quiet_from: 23, quiet_to: 7 },
  device_on: false,
  recent: [
    { title: '22 riders have no seat to Niagara Falls', body: 'Brampton → Niagara Falls', created_at: at('2026-12-23', '15:40:00') },
    { title: 'Facebook has been quiet for 5 hours', body: 'Last post collected 11:20 AM', created_at: at('2026-12-23', '14:20:00') },
  ],
}

function calendar(p: Record<string, unknown>) {
  const end = String(p.p_end)
  return daysBetween(String(p.p_start), end).filter((d) => d < end && d >= '2026-06-05' && d <= todayStr())
    .map((day, i) => ({ day, n: day === todayStr() ? 444 : 380 + (i * 47) % 260 }))
}

const ANSWERS: Record<string, (p: Record<string, unknown>) => unknown> = {
  hq_check: (p) => p.p_pass === 'sample',
  hq2_now: now,
  hq2_summary: summary,
  hq2_routes: () => ({ total_routes: empty() ? 0 : 48, total_short: empty() || calm() ? 0 : 95, rows: routeRows() }),
  hq2_route: route,
  hq2_feed: feed,
  hq2_ride: (p) => ride(String(p.p_ref)),
  hq2_people: people,
  hq2_person: (p) => person(String(p.p_ref)),
  hq2_wa: () => ({ url: 'https://wa.me/' }),
  hq2_lists: lists,
  hq2_search: (p) => search(String(p.p_q)),
  hq2_sources: sources,
  hq2_calendar: calendar,
  hq2_alerts_get: () => structuredClone(alerts),
  hq2_alerts_set: (p) => {
    const key = p.p_key as 'short' | 'quiet' | 'offday' | 'morning' | 'newroute'
    const value = p.p_value as number | null
    Object.assign(alerts.settings[key], { on: p.p_on }, value === null ? {} : { value })
    return structuredClone(alerts)
  },
  hq2_alerts_device: (p) => { alerts.device_on = Boolean(p.p_on); return { ok: true } },
}

export const mockBackend: Backend = async (fn, args) => {
  if (fn !== 'hq_check') {
    if (state === 'loading') await new Promise(() => {})
    if (state === 'error') throw new Error('canceling statement due to statement timeout')
  }
  await new Promise((r) => setTimeout(r, 60))
  return ANSWERS[fn](args)
}
