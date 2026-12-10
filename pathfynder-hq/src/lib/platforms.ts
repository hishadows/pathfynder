export type Platform = 'whatsapp' | 'facebook' | 'poparide'

export const PLATFORMS: { key: Platform; label: string; color: string }[] = [
  { key: 'whatsapp', label: 'WhatsApp', color: 'rgb(var(--c-wa))' },
  { key: 'facebook', label: 'Facebook', color: 'rgb(var(--c-fb))' },
  { key: 'poparide', label: 'Poparide', color: 'rgb(var(--c-pp))' },
]

export const platformMeta = (k: string | null | undefined) => PLATFORMS.find((p) => p.key === k)

/** Selection is stored as the chosen list; empty (or all three) means "All" and is sent to the API as null. */
export function normalizePlatforms(list: Platform[]): Platform[] {
  const uniq = PLATFORMS.map((p) => p.key).filter((k) => list.includes(k))
  return uniq.length === PLATFORMS.length ? [] : uniq
}

export const platformsArg = (list: Platform[]): Platform[] | null => (list.length ? list : null)

export function readPlatformsFromUrl(): Platform[] {
  try {
    const raw = new URLSearchParams(location.search).get('p') ?? ''
    return normalizePlatforms(raw.split(',').filter((x): x is Platform => PLATFORMS.some((p) => p.key === x)))
  } catch { return [] }
}

/** Keep the ?p= query in sync without touching the #tab hash. */
export function writePlatformsToUrl(list: Platform[]) {
  try {
    const url = new URL(location.href)
    if (list.length) url.searchParams.set('p', list.join(','))
    else url.searchParams.delete('p')
    history.replaceState(null, '', url.pathname + url.search + url.hash)
  } catch { /* ignore */ }
}
