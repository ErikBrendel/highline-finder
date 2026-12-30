import { STATES } from './coverage.js'
import { SOURCES } from './sources.js'
import { toUtm33 } from '../shared/geo.js'

export interface StateFacts {
  name: string
  /**
   * What is known about what stands on the ground: a survey's surface model, or the canopy map's
   * estimate, which covers every state.
   */
  canopy: 'measured' | 'estimated'
}

/**
 * A point that is definitely inside a state, for asking the sources what they hold there.
 *
 * The centroid of the largest ring, unless the state is bent round it -- Schleswig-Holstein's
 * average is out in the Baltic -- in which case the ring's own points are walked until one of them
 * has neighbours on both sides, which for these shapes finds land immediately.
 */
function inside(rings: number[][][]): [number, number] {
  const ring = rings.reduce((big, r) => (r.length > big.length ? r : big), rings[0]!)
  const mid = ring.reduce(([x, y], p) => [x + p[0]! / ring.length, y + p[1]! / ring.length], [0, 0])
  if (enclosedBy(ring, mid[0]!, mid[1]!)) return [mid[0]!, mid[1]!]
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i]!
    const b = ring[(i + Math.floor(ring.length / 2)) % ring.length]!
    const p: [number, number] = [(a[0]! + b[0]!) / 2, (a[1]! + b[1]!) / 2]
    if (enclosedBy(ring, p[0], p[1])) return p
  }
  return [mid[0]!, mid[1]!]
}

/** Ray casting, the same rule coverage.ts uses. Kept here rather than exported, it is four lines. */
function enclosedBy(ring: number[][], lon: number, lat: number): boolean {
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i] as [number, number]
    const [xj, yj] = ring[j] as [number, number]
    if (yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside
  }
  return inside
}

/** Read off the surface sources rather than listed, so it cannot go on saying the old thing when one moves. */
export function integration(): StateFacts[] {
  return STATES.filter((s) => s.code !== 'DE').map((s) => {
    const [lon, lat] = inside(s.rings)
    const [e, n] = toUtm33(lat, lon)
    return { name: s.name, canopy: SOURCES.some((src) => src.covers(e, n)) ? 'measured' : 'estimated' }
  })
}
