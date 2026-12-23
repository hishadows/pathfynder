/** Finding room for the words on a line chart. */
export interface Box { x0: number; x1: number; y0: number; y1: number }
export interface Spot { x: number; y: number; anchor: 'start' | 'end' }
type Line = [number, number][]

/** Approximate box of one line of text whose baseline is at y. */
export function textBox(x: number, y: number, text: string, size: number, anchor: 'start' | 'end'): Box {
  const w = text.length * size * 0.56
  return { x0: anchor === 'end' ? x - w : x, x1: anchor === 'end' ? x : x + w, y0: y - size * 0.8, y1: y + size * 0.25 }
}

const overlaps = (a: Box, b: Box) => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0

/** How many points along the lines fall inside the box (with a little air around it). */
function crossings(box: Box, lines: Line[]) {
  const pad = 3
  let n = 0
  for (const line of lines) {
    for (let i = 1; i < line.length; i++) {
      const [ax, ay] = line[i - 1], [bx, by] = line[i]
      const steps = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / 2))
      for (let s = 0; s <= steps; s++) {
        const x = ax + ((bx - ax) * s) / steps, y = ay + ((by - ay) * s) / steps
        if (x > box.x0 - pad && x < box.x1 + pad && y > box.y0 - pad && y < box.y1 + pad) n++
      }
    }
  }
  return n
}

/** The first spot that is clear; if none is, the one that covers the least. */
export function place(spots: Spot[], text: string, size: number, lines: Line[], taken: Box[], limits: { width: number; bottom: number }): Spot {
  let best = spots[0], cost = Infinity
  for (const spot of spots) {
    const box = textBox(spot.x, spot.y, text, size, spot.anchor)
    if (box.x0 < 0 || box.x1 > limits.width || box.y0 < 0 || box.y1 > limits.bottom) continue
    const c = crossings(box, lines) + taken.filter((t) => overlaps(box, t)).length * 1000
    if (c === 0) return spot
    if (c < cost) { best = spot; cost = c }
  }
  return best
}
