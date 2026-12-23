import { useState } from 'react'
import Sheet from './Sheet'
import { Button, Chip } from './ui'
import { fetchFeed, PLATFORMS, type Leaves, type Only, type Platform, type Role } from '../lib/api'
import { NO_FILTERS, queryKey, useQuery, useStore, type Overlay } from '../lib/store'
import { useData } from '../lib/useData'
import { go, useRoute } from '../lib/route'
import { num } from '../lib/format'

const ALL = PLATFORMS.map((p) => p.key)
const WHO: [Role | null, string][] = [[null, 'Everyone'], ['rider', 'Riders'], ['driver', 'Drivers']]
const ONLY: [Only, string][] = [['noseat', 'No seat yet'], ['urgent', 'Urgent'], ['airport', 'Airport'], ['daily', 'Daily commute'], ['nolocation', 'No location']]
const LEAVES: [Leaves | null, string][] = [[null, 'Any time'], ['today', 'Today'], ['tomorrow', 'Tomorrow'], ['weekend', 'This weekend']]

export default function FiltersSheet({ overlay }: { overlay: Overlay }) {
  const store = useStore()
  const q = useQuery(overlay.scope)
  const { screen } = useRoute()
  const [sources, setSources] = useState<Platform[]>(store.platforms.length ? store.platforms : ALL)
  const [filters, setFilters] = useState(store.filters)
  const [area, setArea] = useState(store.area)
  const draftQuery = { ...q, platforms: sources.length === ALL.length ? [] : sources, area }
  const count = useData(`count:${queryKey(draftQuery)}:${JSON.stringify(filters)}`,
    () => fetchFeed(draftQuery, { ...filters, search: '', limit: 1 }))
  const close = () => store.setOverlay(null)

  const toggleSource = (p: Platform) => setSources((list) => {
    const next = list.includes(p) ? list.filter((x) => x !== p) : [...list, p]
    return next.length ? next : ALL
  })
  const toggleOnly = (o: Only) =>
    setFilters((f) => ({ ...f, only: f.only.includes(o) ? f.only.filter((x) => x !== o) : [...f.only, o] }))

  const apply = () => {
    store.setPlatforms(sources)
    store.setArea(area)
    store.setFilters(filters)
    close()
    const narrowed = filters.role || filters.only.length || filters.leaves
    if (narrowed && screen !== 'rides' && screen !== 'ride') go('#rides')
  }

  return (
    <Sheet title="Filters" onClose={close} anchor={overlay.anchor}>
      <Group title="Source">
        {PLATFORMS.map((p) => <Chip key={p.key} on={sources.includes(p.key)} onClick={() => toggleSource(p.key)}>{p.label}</Chip>)}
      </Group>
      <Group title="Who">
        {WHO.map(([k, label]) => <Chip key={label} on={filters.role === k} onClick={() => setFilters((f) => ({ ...f, role: k }))}>{label}</Chip>)}
      </Group>
      <Group title="Show only">
        {ONLY.map(([k, label]) => <Chip key={k} on={filters.only.includes(k)} onClick={() => toggleOnly(k)}>{label}</Chip>)}
      </Group>
      <Group title="Leaves">
        {LEAVES.map(([k, label]) => <Chip key={label} on={filters.leaves === k} onClick={() => setFilters((f) => ({ ...f, leaves: k }))}>{label}</Chip>)}
      </Group>
      <Group title="Area">
        <Chip on={area === 'ca'} onClick={() => setArea('ca')}>Canada only</Chip>
        <Chip on={area === 'all'} onClick={() => setArea('all')}>Everywhere</Chip>
      </Group>
      <div className="sheet-actions">
        <Button variant="ghost" onClick={() => { setSources(ALL); setFilters(NO_FILTERS); setArea('ca') }}>Clear</Button>
        <Button className="grow" onClick={apply}>Show {count.data ? `${num(count.data.total)} ` : ''}{count.data?.total === 1 ? 'ride' : 'rides'}</Button>
      </div>
    </Sheet>
  )
}

const Group = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <div className="group">
    <span className="group-title">{title}</span>
    <div className="chips">{children}</div>
  </div>
)
