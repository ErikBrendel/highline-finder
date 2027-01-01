import { toUtm33, groundDistance } from '../shared/geo.js'
import type { RigHeights } from '../shared/plan.js'

/**
 * The planned line's two ends, and the one rule that governs placing them.
 *
 * Kept apart from the map and the panel because it is the only part of the planner that can refuse
 * something, and it is pure -- given the current pair and a new point it says what the pair becomes.
 */

export interface LatLon {
  lat: number
  lon: number
}

export interface CustomPoints {
  a: LatLon | null
  b: LatLon | null
}

/** Everything that makes a planned line what it is. */
export interface LineSpec extends CustomPoints {
  rig: RigHeights | null
  /** Sag in per cent of span, or null for the default. */
  sag: number | null
}

export const NO_LINE: LineSpec = { a: null, b: null, rig: null, sag: null }

/**
 * Longest span the planner will hold both ends of.
 *
 * Not a rigging limit and not a judgement: a hand-placed line has no length it is too long at, and
 * `maxLength` is a bound on what the *search* enumerates rather than a rule about a span. This
 * exists because a planned line fetches an elevation window for every 256 m it crosses: a stray
 * click on the far side of the map would start pulling down a corridor hundreds of windows long
 * before anyone could stop it. Past this the far end is dropped instead, leaving a single placed
 * point, which fetches nothing at all. A link can still hold a longer line, which is drawn but not
 * measured.
 */
export const PLANNED_MAX_SPAN = 4000

export const tooLong = ({ a, b }: CustomPoints): boolean => !!a && !!b && spanMetres(a, b) > PLANNED_MAX_SPAN

/**
 * Ground distance and bearing between two placed points -- the part of a planned line that needs no
 * elevation at all, so it can be shown while the raster is still on its way.
 *
 * Deliberately the same projection and the same expressions the pipeline uses, so the figures do
 * not shift when the real measurement arrives.
 */
export function spanGeometry(a: LatLon, b: LatLon): { length: number; bearing: number } {
  const [ae, an] = toUtm33(a.lat, a.lon)
  const [be, bn] = toUtm33(b.lat, b.lon)
  return {
    length: groundDistance(ae, an, be, bn),
    bearing: Math.round((Math.atan2(be - ae, bn - an) * 180) / Math.PI + 360) % 360,
  }
}

function spanMetres(a: LatLon, b: LatLon): number {
  return spanGeometry(a, b).length
}

/** Puts one end of the planned line, dropping the far end if the span would be beyond the cap. */
export function place(points: CustomPoints, which: 'a' | 'b', at: LatLon | null): CustomPoints {
  const other = which === 'a' ? points.b : points.a
  const keep = !at || !other || spanMetres(at, other) <= PLANNED_MAX_SPAN
  return which === 'a'
    ? { a: at, b: keep ? points.b : null }
    : { a: keep ? points.a : null, b: at }
}

/**
 * The tightest sag a line may be measured at, in per cent of span.
 *
 * A planned line is measured from the terrain on the spot, so it can be measured at any sag. Only
 * the found lines are bound to the sag the search ran at -- see `visible`.
 */
export const SAG_MIN_PCT = 1
