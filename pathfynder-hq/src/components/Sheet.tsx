import { useEffect, useRef, type CSSProperties, type PointerEvent, type ReactNode } from 'react'
import Icon from './Icon'
import { useDesktop } from '../lib/hooks'

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), textarea, select, [tabindex]:not([tabindex="-1"])'

/** Focus moves in, stays in, Esc closes, focus returns to where it was. */
export function useDialog(onClose: () => void) {
  const ref = useRef<HTMLDivElement>(null)
  const close = useRef(onClose)
  close.current = onClose
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null
    const box = ref.current!
    if (!box.contains(document.activeElement)) box.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); close.current(); return }
      if (e.key !== 'Tab') return
      const items = [...box.querySelectorAll<HTMLElement>(FOCUSABLE)]
      if (!items.length) return
      const first = items[0], last = items[items.length - 1]
      const at = document.activeElement
      if (e.shiftKey && (at === first || at === box)) { e.preventDefault(); last.focus() }
      else if (!e.shiftKey && at === last) { e.preventDefault(); first.focus() }
    }
    document.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = ''
      before?.focus?.()
    }
  }, [])
  return ref
}

/** Bottom sheet on a phone, popover on a computer. */
export default function Sheet({ title, onClose, anchor, width = 420, children }:
  { title: string; onClose: () => void; anchor?: number; width?: number; children: ReactNode }) {
  const desktop = useDesktop()
  const ref = useDialog(onClose)
  const dragFrom = useRef<number | null>(null)

  // Swipe the top of the sheet down to close it.
  const drag = desktop ? {} : {
    onPointerDown: (e: PointerEvent) => { dragFrom.current = e.clientY },
    onPointerUp: (e: PointerEvent) => {
      if (dragFrom.current !== null && e.clientY - dragFrom.current > 60) onClose()
      dragFrom.current = null
    },
  }
  const style: CSSProperties | undefined = desktop
    ? { width, left: anchor ? Math.max(16, Math.min(anchor + 40 - width, window.innerWidth - width - 16)) : (window.innerWidth - width) / 2 }
    : undefined

  return (
    <div className="overlay">
      <div className="scrim" onClick={onClose} />
      <div className={desktop ? 'popover' : 'sheet'} style={style} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} ref={ref}>
        <div className="sheet-top" {...drag}>
          {!desktop && <span className="handle" />}
          <div className="sheet-title">
            <h2>{title}</h2>
            {!desktop && <button type="button" className="icon-btn" aria-label="Close" onClick={onClose}><Icon name="close" size={22} /></button>}
          </div>
        </div>
        {children}
      </div>
    </div>
  )
}
