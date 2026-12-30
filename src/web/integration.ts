import { STATES } from './coverage.js'
import { SOURCES } from './sources.js'
import { ORTHO_SURVEYS, SHADE_SURVEYS, statesCovered } from './surveys.js'
import { toUtm33 } from '../shared/geo.js'

/**
 * How far into this app each German state has got, worked out rather than written down.
 *
 * Every line of it is read off the thing that actually does the work: the surface sources decide
 * whether the canopy is measured, the basemap survey list decides whether the relief and the
 * imagery are the survey's own. A
 * table typed out beside them would be a claim about the code rather than a reading of it, and the
 * first time a service moved it would go on saying the old thing.
 *
 * What it is for is the map in the guide. "Past the border you can still place two anchors by hand"
 * was true and useless: it said nothing about what you would get, and what you get differs
 * across sixteen states.
 */

export type Provenance = 'survey' | 'shared'

export interface StateFacts {
  code: string
  name: string
  /**
   * What is known about what stands on the ground: a survey's surface model, or the canopy map's
   * estimate, which covers every state.
   */
  canopy: 'measured' | 'estimated'
  /**
   * Where building outlines come from: the survey's city model (see `CityModel`), or OpenStreetMap.
   * Their heights are the surface model's wherever the canopy is measured.
   */
  buildings: 'survey' | 'osm'
  /** Relief: the state's own at a metre, or the federal one at five. */
  shade: Provenance
  /** Imagery: the state's own at twenty centimetres or better, or Sentinel-2 at ten metres. */
  ortho: Provenance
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

const ORTHO_STATES = statesCovered(ORTHO_SURVEYS)
const SHADE_STATES = statesCovered(SHADE_SURVEYS)

/** Every state, in the order the map should read them. See {@link StateFacts}. */
export function integration(): StateFacts[] {
  return STATES.filter((s) => s.code !== 'DE').map((s) => {
    const [lon, lat] = inside(s.rings)
    const [e, n] = toUtm33(lat, lon)
    const source = SOURCES.find((src) => src.covers(e, n))
    return {
      code: s.code,
      name: s.name,
      canopy: source ? 'measured' : 'estimated',
      buildings: source?.cityModel?.states.includes(s.name) ? 'survey' : 'osm',
      shade: SHADE_STATES.has(s.name) ? 'survey' : 'shared',
      ortho: ORTHO_STATES.has(s.name) ? 'survey' : 'shared',
    }
  })
}
