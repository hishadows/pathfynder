import { BackHeader } from '../components/Shell'
import PersonCards, { personSub } from '../components/PersonDetail'
import { Part } from '../components/ui'
import { fetchPerson } from '../lib/api'
import { useData } from '../lib/useData'

export default function PersonPage({ refId }: { refId: string }) {
  const load = useData(`person:${refId}`, () => fetchPerson(refId))
  const p = load.data
  return (
    <>
      <BackHeader parent="people" title={p?.name ?? 'Person'} sub={p ? personSub(p) : ' '} />
      <main><Part load={load} what="this person">{(d) => <PersonCards p={d} />}</Part></main>
    </>
  )
}
