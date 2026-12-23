import { useEffect, useState, type KeyboardEvent, type ReactNode } from 'react'
import Icon, { type IconName } from './Icon'
import { Avatar, Card, highlight, Part, RouteName, Tag } from './ui'
import { useDialog } from './Sheet'
import { fetchSearch, type SearchData } from '../lib/api'
import { useStore } from '../lib/store'
import { useData } from '../lib/useData'
import { back, go, personHref, rideHref, routeHref } from '../lib/route'
import { num, plural } from '../lib/format'
import { fmtSeen } from '../lib/time'
import { useDesktop } from '../lib/hooks'

function useSearch() {
  const { area } = useStore()
  const [text, setText] = useState('')
  const [term, setTerm] = useState('')
  useEffect(() => {
    const t = window.setTimeout(() => setTerm(text.trim()), 250)
    return () => window.clearTimeout(t)
  }, [text])
  const ready = term.length >= 2
  const load = useData(ready ? `search:${term}:${area}` : null, () => fetchSearch(term, area))
  return { text, setText, term, ready, load }
}

const personLine = (p: SearchData['people'][number]) =>
  p.offered > p.asked ? `Offers most · ${plural(p.offered, 'offer')}` : `Asks most · ${plural(p.posts, 'post')}`
const routeLine = (r: SearchData['routes'][number]) =>
  `${plural(r.riders, 'rider')}, ${plural(r.drivers, 'driver')}, ${r.short ? `${num(r.short)} short` : 'covered'}`
const nothing = (d: SearchData) => !d.routes.length && !d.people.length && !d.groups.length && !d.posts.length

/** Groups have no page of their own: open the rides list searched for the group. */
export const useGroupSearch = () => {
  const { setFilters, setRange, setRideSearch } = useStore()
  return (name: string) => {
    setRideSearch(name)
    setFilters({ role: null, only: [], leaves: null })
    setRange('main', { preset: '30d' })
    go('#rides')
  }
}

/** Phone: a full page. */
export function SearchPage() {
  const { text, setText, term, ready, load } = useSearch()
  const openGroup = useGroupSearch()
  return (
    <>
      <header className="hero">
        <div className="hero-row">
          <div className="titles"><h1>Search</h1></div>
          <button type="button" className="icon-btn" aria-label="Close search" onClick={() => back('#now')}><Icon name="close" size={22} /></button>
        </div>
        <label className="field on-hero">
          <Icon name="search" size={18} />
          <input type="search" autoFocus aria-label="Search everything" placeholder="Search everything" value={text} onChange={(e) => setText(e.target.value)} />
        </label>
      </header>
      <main>
        {!ready && <span className="quiet pad">Type at least two letters: a city, a name, a group or words in a post.</span>}
        {ready && (
          <Part load={load} what="results">
            {(d) => (
              <>
                {nothing(d) && <span className="quiet pad">Nothing found for “{term}” in the last 30 days.</span>}
                {d.routes.length > 0 && (
                  <Card title="Routes" aside={num(d.routes_total)}>
                    <div className="rows">
                      {d.routes.map((r) => (
                        <a className="row stack" key={`${r.a}>${r.b}`} href={routeHref(r.a, r.b)}>
                          <RouteName a={r.a} b={r.b} size="lg" mark={term} />
                          <span className="quiet">{routeLine(r)}</span>
                        </a>
                      ))}
                    </div>
                  </Card>
                )}
                {d.people.length > 0 && (
                  <Card title="People" aside={num(d.people_total)}>
                    <div className="rows">
                      {d.people.map((p) => (
                        <a className="row person-row center" key={p.ref} href={personHref(p.ref)}>
                          <Avatar name={p.name} tone={p.offered > p.asked ? 'green' : 'blue'} />
                          <span className="row-main"><span className="row-title">{p.name ?? 'Unknown'}</span><span className="quiet">{personLine(p)}</span></span>
                          <Icon name="right" size={18} />
                        </a>
                      ))}
                    </div>
                  </Card>
                )}
                {d.groups.length > 0 && (
                  <Card title="Groups" aside={num(d.groups_total)}>
                    <div className="rows">
                      {d.groups.map((g) => (
                        <button type="button" className="row center" key={g.name} onClick={() => openGroup(g.name)}>
                          <span className="row-main"><span className="row-title">{g.name}</span><span className="quiet">{plural(g.posts, 'post')} in 30 days</span></span>
                          <Icon name="right" size={18} />
                        </button>
                      ))}
                    </div>
                  </Card>
                )}
                {d.posts.length > 0 && (
                  <Card title="Posts" aside={`${num(d.posts_total)} in 30 days`}>
                    <div className="rows">
                      {d.posts.map((p) => (
                        <a className="row center" key={p.ref} href={rideHref(p.ref)}>
                          <span className="row-main">
                            <span className="row-title clamp">{highlight(p.message || `${p.a} → ${p.b}`, term)}</span>
                            <span className="quiet">{p.name ?? 'Unknown'} · {fmtSeen(p.ts)}</span>
                          </span>
                          <Icon name="right" size={18} />
                        </a>
                      ))}
                    </div>
                  </Card>
                )}
              </>
            )}
          </Part>
        )}
      </main>
    </>
  )
}

interface Option { key: string; section: string; node: ReactNode; run: () => void; icon?: IconName; stays?: boolean }

/** Computer: a dialog over the current screen, driven by arrows and Enter. */
export function SearchDialog({ onClose }: { onClose: () => void }) {
  const { text, setText, term, ready, load } = useSearch()
  const { setDrivers, setTheme } = useStore()
  const openGroup = useGroupSearch()
  const desktop = useDesktop()
  const ref = useDialog(onClose)
  const [at, setAt] = useState(0)
  useEffect(() => setAt(0), [term])

  const d = ready ? load.data : undefined
  // Replace the #search entry, so Back does not reopen the dialog.
  const to = (hash: string) => () => location.replace(hash)
  const dark = document.documentElement.classList.contains('dark')
  const options: Option[] = [
    ...(d?.routes ?? []).map((r) => ({
      key: `r${r.a}>${r.b}`, section: 'Routes', run: to(routeHref(r.a, r.b)),
      node: <><RouteName a={r.a} b={r.b} />{r.short > 0 && <Tag tone="amber">{num(r.short)} short</Tag>}</>,
    })),
    ...(d?.people ?? []).map((p) => ({
      key: p.ref, section: 'People', run: to(personHref(p.ref)),
      node: <><Avatar name={p.name} tone={p.offered > p.asked ? 'green' : 'blue'} /><span className="row-main"><span className="row-title">{p.name ?? 'Unknown'}</span><span className="quiet">{personLine(p)}</span></span></>,
    })),
    ...(d?.groups ?? []).map((g) => ({
      key: `g${g.name}`, section: 'Groups', run: () => openGroup(g.name),
      node: <span className="row-main"><span className="row-title">{g.name}</span><span className="quiet">{plural(g.posts, 'post')} in 30 days</span></span>,
    })),
    ...(d?.posts ?? []).map((p) => ({
      key: `p${p.ref}`, section: 'Posts', run: to(rideHref(p.ref)),
      node: <span className="row-main"><span className="row-title clamp">{highlight(p.message || `${p.a} → ${p.b}`, term)}</span><span className="quiet">{p.name ?? 'Unknown'} · {fmtSeen(p.ts)}</span></span>,
    })),
    ...(d?.routes[0] ? [{
      key: 'drivers', section: 'Do something', icon: 'chat' as IconName,
      run: () => { const r = d.routes[0]; desktop ? location.replace(routeHref(r.a, r.b)) : setDrivers({ a: r.a, b: r.b }) },
      node: <span>Get drivers for {d.routes[0].a} → {d.routes[0].b}</span>,
    }] : []),
    { key: 'theme', stays: true, section: 'Do something', icon: 'moon' as IconName, run: () => setTheme(dark ? 'light' : 'dark'), node: <span>Switch to {dark ? 'light' : 'dark'}</span> },
  ]

  // Opening another page closes the dialog by itself.
  const run = (o: Option) => { if (o.stays) onClose(); o.run() }
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setAt((i) => Math.min(i + 1, options.length - 1)) }
    if (e.key === 'ArrowUp') { e.preventDefault(); setAt((i) => Math.max(i - 1, 0)) }
    if (e.key === 'Enter' && options[at]) { e.preventDefault(); run(options[at]) }
  }

  return (
    <div className="overlay">
      <div className="scrim" onClick={onClose} />
      <div className="search-box" role="dialog" aria-modal="true" aria-label="Search everything" tabIndex={-1} ref={ref}>
        <div className="search-input">
          <Icon name="search" />
          <input autoFocus aria-label="Search everything" placeholder="Search everything" value={text}
            onChange={(e) => setText(e.target.value)} onKeyDown={onKey} />
          <button type="button" className="key" onClick={onClose}>Esc</button>
        </div>
        <div className="search-results">
          {load.failedAt && ready && <span className="quiet pad" role="alert">Couldn't search. <button type="button" className="link" onClick={load.retry}>Try again</button></span>}
          {ready && d && nothing(d) && <span className="quiet pad">Nothing found for “{term}” in the last 30 days.</span>}
          {options.map((o, i) => (
            <div key={o.key}>
              {options[i - 1]?.section !== o.section && <div className="search-section">{o.section}</div>}
              <button type="button" className={`search-option ${i === at ? 'on' : ''}`} onClick={() => run(o)} onMouseMove={() => setAt(i)}>
                {o.icon && <Icon name={o.icon} size={18} />}{o.node}{i === at && <span className="key push">Enter</span>}
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
