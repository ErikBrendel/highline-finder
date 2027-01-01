import countries from './countries.json'
import { DEV_MODE } from './devMode.js'
import type { Bbox } from './inView.js'
import states from './states.json'

/**
 * Which survey's ground a point is on, roughly and without asking anybody.
 *
 * The elevation sources have to choose a service before any request is made, and a bounding box is
 * a poor way to choose: Brandenburg's box takes in a corner of Saxony-Anhalt and most of Berlin's
 * surroundings, so a window over Halle used to be offered to Brandenburg first, declined, and only
 * then offered to the survey that holds it. That is a wasted round trip on every new area.
 *
 * So each source carries the outline of its state, simplified to a couple of kilometres and
 * bundled with the app -- thirty kilobytes for all sixteen, no fetch, synchronous. It is a hint and
 * never an authority: a source that is asked about ground it does not hold still declines, and the
 * next one is asked. What it saves is asking a survey four hundred kilometres from its territory.
 */

export interface StateOutline {
  /** Two letters, as on a licence plate. `DE` is the country rather than a state. */
  code: string
  name: string
  rings: number[][][]
}

export const STATES = states as StateOutline[]

export const COUNTRIES = countries as Omit<StateOutline, 'code'>[]

/** Where lines can be measured: Germany, and in developer mode the other countries with an open surface model. */
export const MEASURABLE = ['Germany', ...(DEV_MODE ? COUNTRIES.map((c) => c.name) : [])]

const byName = new Map([...STATES, ...COUNTRIES].map((o) => [o.name, o.rings]))

/**
 * How far outside a coarse outline still counts as inside it.
 *
 * Two things have to fit in here. The simplification, which can cut a couple of kilometres across a
 * bend, and the fact that a survey usually answers a little way past its own border. Being generous
 * costs one request that comes back empty; being mean costs ground nobody can measure.
 */
export const SOURCE_MARGIN = 6000

const METRES_PER_DEGREE = 111_320

/** Whether a ring encloses the point, by ray casting. Degrees; the ring is closed implicitly. */
function encloses(ring: number[][], lon: number, lat: number): boolean {
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i] as [number, number]
    const [xj, yj] = ring[j] as [number, number]
    if (yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside
  }
  return inside
}

/** Distance from the point to the nearest edge of a ring, in metres. */
function distanceTo(ring: number[][], lon: number, lat: number): number {
  // Degrees to metres about this latitude, so a comparison in metres means what it says.
  const kx = METRES_PER_DEGREE * Math.cos((lat * Math.PI) / 180)
  const ky = METRES_PER_DEGREE
  let best = Infinity
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const ax = (ring[j]![0]! - lon) * kx
    const ay = (ring[j]![1]! - lat) * ky
    const bx = (ring[i]![0]! - lon) * kx
    const by = (ring[i]![1]! - lat) * ky
    const dx = bx - ax
    const dy = by - ay
    const len2 = dx * dx + dy * dy
    const t = len2 > 0 ? Math.min(1, Math.max(0, -(ax * dx + ay * dy) / len2)) : 0
    best = Math.min(best, Math.hypot(ax + dx * t, ay + dy * t))
  }
  return best
}

/** Whether a named state's ground is at or near this point. Unknown names cover everywhere. */
export function nearState(name: string, lon: number, lat: number, margin = SOURCE_MARGIN): boolean {
  const rings = byName.get(name)
  if (!rings) return true
  return rings.some((r) => encloses(r, lon, lat) || distanceTo(r, lon, lat) <= margin)
}

/** Whether any of a named state's ground is in the view. */
export function stateInView(name: string, view: Bbox, margin = SOURCE_MARGIN): boolean {
  const [south, west, north, east] = view
  const inView = ([lon, lat]: number[]) => lon! >= west && lon! <= east && lat! >= south && lat! <= north
  if (byName.get(name)?.some((ring) => ring.some(inView))) return true
  // No corner of the outline is on screen, so the view is all inside, all outside or on one edge.
  return [west, east].some((lon) => [south, north].some((lat) => nearState(name, lon, lat, margin)))
}

/**
 * A state's bounding box in degrees -- west, south, east, north -- for skipping pointless requests.
 *
 * Derived rather than written down. A map layer only needs to know roughly where its survey has
 * imagery, and every box that used to be typed into MapView by hand was a second statement of
 * something these outlines already say -- one that drifts, and that nobody notices has drifted
 * because a box slightly too small only shows up as missing tiles in one corner of one state.
 *
 * Padded by the same margin the coverage test allows, for the same reason: a survey renders a
 * little way past its own border, and being generous costs one blank tile.
 */
export function stateBox(name: string): [number, number, number, number] {
  const rings = byName.get(name)
  if (!rings) throw new Error(`no outline named ${name}`)
  const points = rings.flat()
  const lons = points.map((p) => p[0]!)
  const lats = points.map((p) => p[1]!)
  const pad = SOURCE_MARGIN / METRES_PER_DEGREE
  return [
    Math.min(...lons) - pad,
    Math.min(...lats) - pad,
    Math.max(...lons) + pad,
    Math.max(...lats) + pad,
  ]
}
