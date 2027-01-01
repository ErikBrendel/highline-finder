import type { Feature, FeatureCollection, MultiPolygon, Position } from 'geojson'
import { toUtm33 } from './geo.js'

/**
 * The strictly protected areas, from `npm run protected`: nature reserves, national parks, core zones
 * and natural monuments. Not landscape protection areas and nature parks, which cover so much of the
 * country that being in one says little.
 *
 * In files of 64 km, and an area whole in each one it reaches into.
 */
export type ProtectedArea = Feature<MultiPolygon, AreaProperties> & { id: number }
export interface AreaProperties {
  title: string
  name: string
  /** As OpenStreetMap writes it: `de:Title`. */
  wikipedia?: string
  website?: string
}
export type ProtectedAreas = FeatureCollection<MultiPolygon, AreaProperties> & { features: ProtectedArea[] }

const FILE_M = 64_000

/** The files reaching over a stretch of ground in EPSG:25833. */
export function protectedFiles({ minE, minN, maxE, maxN }: { minE: number; minN: number; maxE: number; maxN: number }): string[] {
  const files: string[] = []
  for (let x = Math.floor(minE / FILE_M); x <= Math.floor(maxE / FILE_M); x++) {
    for (let y = Math.floor(minN / FILE_M); y <= Math.floor(maxN / FILE_M); y++) files.push(`${x}_${y}.json`)
  }
  return files
}

interface End { lat: number; lon: number }

export function protectedFilesAt(a: End, b: End): string[] {
  const [[ae, an], [be, bn]] = [toUtm33(a.lat, a.lon), toUtm33(b.lat, b.lon)]
  return protectedFiles({ minE: Math.min(ae, be), minN: Math.min(an, bn), maxE: Math.max(ae, be), maxN: Math.max(an, bn) })
}

const sideOf = (p: Position, q: Position, r: Position) => (q[0]! - p[0]!) * (r[1]! - p[1]!) - (q[1]! - p[1]!) * (r[0]! - p[0]!)

const cross = (a: Position, b: Position, p: Position, q: Position) =>
  sideOf(a, b, p) > 0 !== sideOf(a, b, q) > 0 && sideOf(p, q, a) > 0 !== sideOf(p, q, b) > 0

/** Even-odd over all rings, so that a hole is outside. */
export function inside(rings: Position[][], [x, y]: Position): boolean {
  let within = false
  for (const ring of rings) {
    for (let i = 1; i < ring.length; i++) {
      const [[px, py], [qx, qy]] = [ring[i - 1] as [number, number], ring[i] as [number, number]]
      if (py > y! !== qy > y! && x! < ((qx - px) * (y! - py)) / (qy - py) + px) within = !within
    }
  }
  return within
}

const boxes = new WeakMap<Position[], [number, number, number, number]>()

function boxOf(ring: Position[]): [number, number, number, number] {
  const known = boxes.get(ring)
  if (known) return known
  const box: [number, number, number, number] = [Infinity, Infinity, -Infinity, -Infinity]
  for (const [x, y] of ring as [number, number][]) {
    box[0] = Math.min(box[0], x)
    box[1] = Math.min(box[1], y)
    box[2] = Math.max(box[2], x)
    box[3] = Math.max(box[3], y)
  }
  boxes.set(ring, box)
  return box
}

/** The areas a line has an anchor in or passes over. */
export function areasUnder(areas: Iterable<ProtectedArea>, a: End, b: End): ProtectedArea[] {
  const [p, q] = [[a.lon, a.lat], [b.lon, b.lat]] as [Position, Position]
  const touched = new Map<number, ProtectedArea>()
  for (const area of areas) {
    const hit = area.geometry.coordinates.some((rings) => {
      const [west, south, east, north] = boxOf(rings[0]!)
      if (Math.max(a.lon, b.lon) < west || Math.min(a.lon, b.lon) > east) return false
      if (Math.max(a.lat, b.lat) < south || Math.min(a.lat, b.lat) > north) return false
      return inside(rings, p) || rings.some((ring) => ring.some((at, i) => i > 0 && cross(p, q, ring[i - 1]!, at)))
    })
    if (hit) touched.set(area.id, area)
  }
  return [...touched.values()]
}
