export const num = (n: number | null | undefined) => (n ?? 0).toLocaleString('en-CA')
export const plural = (n: number, one: string, many = `${one}s`) => `${num(n)} ${n === 1 ? one : many}`

/** Rounded percent change, or null when there is nothing to compare with. */
export const pctChange = (now: number, before: number) => (before > 0 ? Math.round(((now - before) / before) * 100) : null)
export const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0')
export const signedPct = (n: number) => `${signed(n)}%`

export const ratio = (riders: number, drivers: number) => (drivers > 0 ? (riders / drivers).toFixed(1) : null)

export const initials = (name: string) =>
  name.split(/\s+/).map((w) => w.replace(/[^\p{L}\p{N}]/gu, '')[0] ?? '').join('').slice(0, 2).toUpperCase() || '?'

/** Belt and braces: the backend masks numbers, this catches anything left over. */
export const maskPhone = (s: string) =>
  s.replace(/\+?\(?\d(?:[\s().-]{0,2}\d){7,}/g, (m) => {
    const digits = m.replace(/\D/g, '').length
    return digits >= 10 || /\d{8,}/.test(m) ? '[number hidden]' : m
  })
