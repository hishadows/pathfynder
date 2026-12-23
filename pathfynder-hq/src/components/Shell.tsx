import type { MouseEvent, ReactNode } from 'react'
import Icon, { type IconName } from './Icon'
import { useStore, resolveRange, type Scope } from '../lib/store'
import { PLATFORMS, platformLabel } from '../lib/api'
import { back, href, type Screen } from '../lib/route'
import { useDesktop } from '../lib/hooks'

const TABS: [Screen, string, IconName][] = [
  ['now', 'Now', 'pulse'], ['routes', 'Routes', 'route'], ['rides', 'Rides', 'list'], ['people', 'People', 'people'], ['trends', 'Trends', 'chart'],
]
export const SECTIONS: Screen[] = TABS.map((t) => t[0])

export function Pills({ scope = 'main', sources = true }: { scope?: Scope; sources?: boolean }) {
  const { ranges, platforms, setOverlay } = useStore()
  const open = (kind: 'date' | 'filters') => (e: MouseEvent<HTMLButtonElement>) =>
    setOverlay({ kind, scope, anchor: e.currentTarget.getBoundingClientRect().right })
  const label = platforms.length === 0 || platforms.length === PLATFORMS.length ? 'All sources' : platforms.map(platformLabel).join(' + ')
  return (
    <>
      <button type="button" className="pill" aria-haspopup="dialog" onClick={open('date')}>
        <Icon name="calendar" size={16} />{resolveRange(ranges[scope]).label}<Icon name="down" size={14} />
      </button>
      {sources && (
        <button type="button" className="pill" aria-haspopup="dialog" onClick={open('filters')}>
          <Icon name="data" size={16} />{label}<Icon name="down" size={14} />
        </button>
      )}
    </>
  )
}

export function HeaderIcons() {
  return (
    <>
      <a className="icon-btn" href="#search" aria-label="Search"><Icon name="search" size={22} /></a>
      <a className="icon-btn" href="#settings" aria-label="Settings"><Icon name="gear" size={22} /></a>
    </>
  )
}

export const SearchPill = () => (
  <a className="pill pill-search" href="#search">
    <Icon name="search" size={16} />Search everything<kbd>/</kbd>
  </a>
)

/** Title header of a main section. */
export function PageHeader({ title, sub, scope = 'main', sources = true }: { title: string; sub: ReactNode; scope?: Scope; sources?: boolean }) {
  const desktop = useDesktop()
  const titles = <div className="titles"><h1>{title}</h1><p>{sub}</p></div>
  if (desktop) {
    return <header className="hero hero-bar">{titles}<Pills scope={scope} sources={sources} /><SearchPill /></header>
  }
  return (
    <header className="hero">
      <div className="hero-row">{titles}<HeaderIcons /></div>
      <div className="pills"><Pills scope={scope} sources={sources} /></div>
    </header>
  )
}

/** Header of a page reached from a section (route, person, sources, settings). */
export function BackHeader({ title, sub, parent }: { title: string; sub: ReactNode; parent: Screen }) {
  return (
    <header className="hero hero-back">
      <button type="button" className="icon-btn" aria-label="Back" onClick={() => back(href(parent))}><Icon name="left" size={22} /></button>
      <div className="titles"><h1>{title}</h1><p>{sub}</p></div>
    </header>
  )
}

export function TabBar({ active }: { active: Screen }) {
  return (
    <nav className="tabbar" aria-label="Sections">
      {TABS.map(([key, label, icon]) => (
        <a key={key} href={href(key)} aria-current={active === key ? 'page' : undefined}>
          <span><Icon name={icon} /></span>{label}
        </a>
      ))}
    </nav>
  )
}

export function Sidebar({ active, needs, late }: { active: Screen; needs: number; late: number }) {
  const items: [Screen, string, IconName, string?][] = [
    ...TABS.map(([k, l, i]) => [k, l, i, k === 'now' && needs ? String(needs) : undefined] as [Screen, string, IconName, string?]),
    ['sources', 'Sources', 'data', late ? `${late} late` : undefined],
    ['settings', 'Settings', 'gear'],
  ]
  return (
    <nav className="sidebar" aria-label="Sections">
      <div className="brand"><img src="/logo.png" alt="Pathfynder" width={36} height={36} /><span>Pathy HQ</span></div>
      {items.map(([key, label, icon, badge]) => (
        <a key={key} href={href(key)} aria-current={active === key ? 'page' : undefined}>
          <Icon name={icon} /><span>{label}</span>{badge && <span className="tag tag-amber">{badge}</span>}
        </a>
      ))}
    </nav>
  )
}
