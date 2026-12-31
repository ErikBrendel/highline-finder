import type { Pos } from '../shared/grid.js'

/** The square of ground currently on screen, which outlives the line that chose it. */
export interface Ground {
  centre: Pos
  halfSide: number
  /** Height everything in the scene is measured from -- the floor of the patch. */
  datum: number
}

/** The middle of everything to be shown, and how far it reaches from there along either axis. */
function spread(points: Pos[]): { centre: Pos; reach: number } {
  const es = points.map((p) => p.e)
  const ns = points.map((p) => p.n)
  const [e0, e1, n0, n1] = [Math.min(...es), Math.max(...es), Math.min(...ns), Math.max(...ns)]
  return { centre: { e: (e0 + e1) / 2, n: (n0 + n1) / 2 }, reach: Math.max(e1 - e0, n1 - n0) / 2 }
}
/**
 * Ground for the span to sit in rather than fill: a line with nothing around it says little. The
 * spot's other lines are fitted in too, with room round their ends.
 */
const wantedHalfSide = (length: number, reach: number) => Math.max(140, length * 0.85, reach + 60)

/**
 * Whether a patch is too wide for exact ground, which costs a set of requests for every 256 m square
 * of it: 60 to 80 squares at this limit, over a thousand for a line of 6 km.
 */
export const onlyRough = (halfSide: number) => halfSide > 1000

/** How much larger or smaller than wanted a patch may be before it is read again. */
const TOO_SMALL = 1.3
const TOO_LARGE = 0.62

/** The two ends of the open line. */
export interface Ends {
  a: Pos
  b: Pos
}

/** The square for a view of a line and what else has to fit, or of a whole spot where no line is open. */
export function squareFor(ends: Ends | null, others: Pos[]): Pick<Ground, 'centre' | 'halfSide'> {
  const { centre, reach } = spread([...(ends ? [ends.a, ends.b] : []), ...others])
  return { centre, halfSide: wantedHalfSide(ends ? Math.hypot(ends.b.e - ends.a.e, ends.b.n - ends.a.n) : 0, reach) }
}

/** Ground at least as wide as the patch that view can have. */
export function landAround(ends: Ends | null, others: Pos[]): Pick<Ground, 'centre' | 'halfSide'> & { rough: boolean } {
  const { centre, halfSide } = squareFor(ends, others)
  return { centre, halfSide: halfSide / TOO_LARGE, rough: onlyRough(halfSide) }
}

/** Whether a line's own box shares any of that ground. */
export const mayCross = ({ centre, halfSide }: Pick<Ground, 'centre' | 'halfSide'>, a: Pos, b: Pos) =>
  Math.min(a.e, b.e) <= centre.e + halfSide && Math.max(a.e, b.e) >= centre.e - halfSide &&
  Math.min(a.n, b.n) <= centre.n + halfSide && Math.max(a.n, b.n) >= centre.n - halfSide

/** Share of the patch's half-width that must stay clear beyond each anchor. */
const EDGE_ROOM = 0.25

/** How near the patch held must be to the one wanted for a new one to be no gain, as a share of its size. */
const ALIKE = 0.1

/**
 * Whether the ground under the view has to be read again.
 *
 * Sticky on purpose. Dragging an anchor moves the line, and re-reading a quarter of a million
 * heights for every few metres of that would make the view stutter exactly while it is being used.
 * A patch is built with room around the span, so the span can wander inside it.
 *
 * What forces a rebuild is an anchor running out of ground. An anchor near the edge of the square
 * is an anchor you cannot see the surroundings of, which is the one thing this view is for -- and
 * the midpoint can sit comfortably in the middle while an end is out at the rim, so it is the ends
 * that are asked. Measured per axis rather than as a distance, because the patch is a square: an
 * anchor is short of ground when it is close to a *side*, not when it is far from the centre.
 *
 * A wide spot has anchors that near the side in any patch, so one much like the held one is not read
 * again: opening and closing the lines of a spot stays on the same ground.
 */
export function stale(held: Ground | null, ends: Ends | null, others: Pos[] = []): boolean {
  if (!held) return true
  const { centre, halfSide: want } = squareFor(ends, others)
  if (want > held.halfSide * TOO_SMALL || want < held.halfSide * TOO_LARGE) return true
  const off = Math.max(Math.abs(centre.e - held.centre.e), Math.abs(centre.n - held.centre.n), Math.abs(want - held.halfSide))
  if (off < want * ALIKE) return false
  const room = held.halfSide * (1 - EDGE_ROOM)
  return [...(ends ? [ends.a, ends.b] : []), ...others].some(
    (p) => Math.max(Math.abs(p.e - held.centre.e), Math.abs(p.n - held.centre.n)) > room,
  )
}
