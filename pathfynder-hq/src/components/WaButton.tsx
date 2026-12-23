import { useState } from 'react'
import Icon from './Icon'
import { Button } from './ui'
import { openWhatsApp } from '../lib/wa'

export default function WaButton({ refId, name, round = false }: { refId: string; name?: string | null; round?: boolean }) {
  const [failed, setFailed] = useState(false)
  const click = async () => { setFailed(false); setFailed(!(await openWhatsApp(refId))) }
  if (round) {
    return (
      <div className="wa-wrap center">
        <button type="button" className="wa-round" onClick={click} aria-label={`Message ${name ?? 'driver'} on WhatsApp`}>
          <Icon name={failed ? 'warn' : 'chat'} />
        </button>
        {failed && <span className="note" role="alert">Could not open WhatsApp.</span>}
      </div>
    )
  }
  return (
    <div className="wa-wrap">
      <Button variant="wa" icon="chat" onClick={click}>Message on WhatsApp</Button>
      {failed && <span className="note" role="alert">Could not open WhatsApp. Try again.</span>}
    </div>
  )
}
