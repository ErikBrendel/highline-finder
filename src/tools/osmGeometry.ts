import { toUtm33 } from '../shared/geo.js'

/**
 * What turning OpenStreetMap ways into geometry takes, for the tools that read an extract:
 * `npm run osm` (roads and water) and `npm run osm:buildings`.
 */

/**
 * Node ids, gathered with repeats and then sorted and made unique.
 *
 * Typed rather than a Set: V8 caps a Set at 2^24 entries and Germany's roads and water refer to
 * well over a hundred million nodes.
 */
export class IdList {
  private ids = new Float64Array(1 << 20)
  length = 0

  push(id: number): void {
    if (this.length === this.ids.length) {
      const grown = new Float64Array(this.length * 2)
      grown.set(this.ids)
      this.ids = grown
    }
    this.ids[this.length++] = id
  }

  at(i: number): number {
    return this.ids[i]!
  }

  sortedUnique(): Float64Array {
    const s = this.ids.slice(0, this.length).sort()
    let w = 0
    for (let i = 0; i < s.length; i++) if (w === 0 || s[i] !== s[w - 1]) s[w++] = s[i]!
    return s.subarray(0, w)
  }
}

export function indexOf(sorted: Float64Array, id: number): number {
  let lo = 0
  let hi = sorted.length - 1
  while (lo <= hi) {
    const mid = (lo + hi) >>> 1
    const v = sorted[mid]!
    if (v === id) return mid
    if (v < id) lo = mid + 1
    else hi = mid - 1
  }
  return -1
}

/**
 * Stitches a multipolygon's outer member ways into closed rings.
 *
 * A big lake or a river is a relation whose outline is split across several ways that only form a
 * ring once joined end to end, and in no particular order or direction. Emitting them separately --
 * which is what the Overpass code did -- gives open polylines, and a point-in-polygon test on an
 * open polyline answers nonsense. Anything that will not close is dropped and counted.
 */
export function stitch(parts: number[][]): { rings: number[][]; dropped: number } {
  const open = parts.filter((p) => p.length >= 4)
  const rings: number[][] = []
  let dropped = 0
  const endsMatch = (a: number[], b: number[]) =>
    Math.abs(a[a.length - 2]! - b[0]!) < 0.5 && Math.abs(a[a.length - 1]! - b[1]!) < 0.5

  /** Attaches whichever remaining part continues this chain, in either direction. */
  const extend = (ring: number[]): number[] | null => {
    for (let i = 0; i < open.length; i++) {
      const forward = endsMatch(ring, open[i]!)
      if (!forward && !endsMatch(ring, reverse(open[i]!))) continue
      const next = forward ? open[i]! : reverse(open[i]!)
      open.splice(i, 1)
      return ring.concat(next.slice(2))
    }
    return null
  }

  while (open.length) {
    let ring = open.pop()!
    while (!endsMatch(ring, ring)) {
      const grown = extend(ring)
      if (grown) {
        ring = grown
        continue
      }
      // Nothing continues this end. The seed was in the middle of the ring as often as not, so the
      // rest of it attaches at the *front* -- turn the chain around and keep going from there.
      // Only when neither end takes anything is the ring genuinely unfinishable.
      const flipped = extend(reverse(ring))
      if (!flipped) break
      ring = flipped
    }
    if (endsMatch(ring, ring)) rings.push(ring)
    else dropped++
  }
  return { rings, dropped }
}

const reverse = (pts: number[]): number[] => {
  const out: number[] = []
  for (let i = pts.length - 2; i >= 0; i -= 2) out.push(pts[i]!, pts[i + 1]!)
  return out
}

const PER_DEGREE = 100

/**
 * WGS84 to EPSG:25833 through a grid of corners a hundredth of a degree apart, for tools that carry
 * hundreds of millions of points across. A cell is a kilometre at most, over which the projection
 * bends by a few centimetres, and proj4 itself is what such a run would otherwise spend its time on.
 */
export function gridProjector(): (lat: number, lon: number) => [number, number] {
  const corners = new Map<number, [number, number]>()
  const corner = (y: number, x: number): [number, number] => {
    const key = y * 100_000 + x
    let at = corners.get(key)
    if (!at) corners.set(key, (at = toUtm33(y / PER_DEGREE, x / PER_DEGREE)))
    return at
  }
  return (lat, lon) => {
    const y = Math.floor(lat * PER_DEGREE)
    const x = Math.floor(lon * PER_DEGREE)
    const v = lat * PER_DEGREE - y
    const u = lon * PER_DEGREE - x
    const [sw, se, nw, ne] = [corner(y, x), corner(y, x + 1), corner(y + 1, x), corner(y + 1, x + 1)]
    const mix = (i: 0 | 1) => (sw[i] * (1 - u) + se[i] * u) * (1 - v) + (nw[i] * (1 - u) + ne[i] * u) * v
    return [mix(0), mix(1)]
  }
}
