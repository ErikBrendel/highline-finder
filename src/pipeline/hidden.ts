import type { Candidate } from '../shared/types.js'
import { toUtm33 } from '../shared/geo.js'
import { get } from './r2.js'

/** A place whose owner, or the people looking after it, asked for it not to be shown. */
export interface HiddenPlace {
  lat: number
  lon: number
  /** In metres. */
  radius: number
}

type Ends = Pick<Candidate, 'a' | 'b'>

/** How near a line comes to a point, anywhere along it. */
function distanceTo([e, n]: [number, number], { a, b }: Ends): number {
  const [dE, dN] = [b.e - a.e, b.n - a.n]
  const along = ((e - a.e) * dE + (n - a.n) * dN) / (dE * dE + dN * dN)
  const t = Math.min(1, Math.max(0, along))
  return Math.hypot(a.e + t * dE - e, a.n + t * dN - n)
}

/** Whether a line comes into any of the places. */
export function hiddenBy(places: HiddenPlace[]): (line: Ends) => boolean {
  const circles = places.map(({ lat, lon, radius }) => ({ at: toUtm33(lat, lon), radius }))
  return (line) => circles.some(({ at, radius }) => distanceTo(at, line) < radius)
}

/**
 * Kept in the bucket, outside what the proxy serves: in this public repo the list would point at
 * the very places it hides. A missing list stops publishing, which would show them all again.
 */
export async function hiddenPlaces(): Promise<HiddenPlace[]> {
  const held = await get('hidden.json')
  if (!held) throw new Error('hidden.json is missing from the bucket; an empty list is []')
  return JSON.parse(held.toString('utf8')) as HiddenPlace[]
}
