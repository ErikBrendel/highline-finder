import { distance, type XY } from './sheetFit.js'

/** How close two ends are to count as one anchor area. */
const ANCHOR_AREA = 5

interface Span { a: XY; b: XY }

/**
 * Whether two lines cross right beside an anchor area they share. Riggers order anchors by
 * direction, so there it usually means that two ends are swapped.
 */
export function crossAtAnchor(one: Span, other: Span): boolean {
  const [ax, ay] = one.a
  const [cx, cy] = other.a
  const [ux, uy] = [one.b[0] - ax, one.b[1] - ay]
  const [vx, vy] = [other.b[0] - cx, other.b[1] - cy]
  const turn = ux * vy - uy * vx
  const t = ((cx - ax) * vy - (cy - ay) * vx) / turn
  const s = ((cx - ax) * uy - (cy - ay) * ux) / turn
  // A line that starts exactly on another one's end or span touches it, it does not cross.
  const inside = (share: number) => share > 1e-3 && share < 1 - 1e-3
  if (!inside(t) || !inside(s)) return false
  const at: XY = [ax + t * ux, ay + t * uy]
  return [one.a, one.b].some((p) => distance(p, at) < ANCHOR_AREA &&
    [other.a, other.b].some((q) => distance(q, at) < ANCHOR_AREA && distance(p, q) < ANCHOR_AREA))
}
