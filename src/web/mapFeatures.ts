import type { FoundLine } from '../shared/foundLines.js'
import { toUtm33, toWgs84 } from '../shared/geo.js'
import { sideHalfWidthAt } from '../shared/profile.js'
import type { Params } from '../shared/types.js'
import type { HeatSpot } from './heat.js'
import { spanGeometry, type CustomPoints, type LatLon } from './planPoints.js'

/**
 * Feature ids must be numeric: MapLibre cannot use a non-numeric string id with feature-state, and
 * a paint expression that reads feature-state on such a source silently fails to render. So the id
 * is the array index and the candidate's own id travels in `properties.cid`.
 *
 * Emitted worst-first, because MapLibre draws later features over earlier ones, so the best line in
 * a bundle of overlapping ones is the one you see and can click. Sorted here rather than relying on
 * the order the caller passes -- and after the index is assigned, so ids still line up with the
 * array the selection effect searches.
 */
export function toGeoJson(cs: FoundLine[]): GeoJSON.FeatureCollection {
  return {
    type: 'FeatureCollection',
    features: cs
      .map((c, i) => ({
        type: 'Feature' as const,
        id: i,
        properties: { cid: c.id, score: c.score, length: c.length },
        geometry: {
          type: 'LineString' as const,
          coordinates: [[c.a.lon, c.a.lat], [c.b.lon, c.b.lat]],
        },
      }))
      .sort((x, y) => x.properties.score - y.properties.score),
  }
}

export const emptyCollection: GeoJSON.FeatureCollection = { type: 'FeatureCollection', features: [] }

/**
 * The found lines from far out, as a heatmap rather than circles: the question at that zoom is
 * "where is there anything", and overlapping soft blobs answer it where hundreds of discrete dots
 * would just read as noise.
 */
export const heatGeoJson = (spots: HeatSpot[]): GeoJSON.FeatureCollection => ({
  type: 'FeatureCollection',
  features: spots.map(({ lat, lon, weight }) => ({
    type: 'Feature',
    properties: { weight },
    geometry: { type: 'Point', coordinates: [lon, lat] },
  })),
})

/**
 * The lens the line's clearance is actually measured across, as a polygon.
 *
 * Zero half-width at each anchor, widest at midspan -- see shared/profile.ts. Drawn because the
 * band is otherwise invisible: a line rejected for what stands three metres to its side looks, on
 * the map, like a line over open ground. Twenty-four points a side is smooth at any zoom the
 * planner is usable at, and the shape is built in projected metres and converted once per point so
 * the two edges stay parallel to the span rather than to the meridian.
 */
export function bandFeature(a: LatLon, b: LatLon, p: Params): GeoJSON.FeatureCollection {
  const [ae, an] = toUtm33(a.lat, a.lon)
  const [be, bn] = toUtm33(b.lat, b.lon)
  const length = Math.hypot(be - ae, bn - an)
  if (!(length > 0) || !(sideHalfWidthAt(0.5, length, p) > 0)) return emptyCollection

  const pe = -(bn - an) / length
  const pn = (be - ae) / length
  const STEPS = 24
  const edge = (sign: number) =>
    Array.from({ length: STEPS + 1 }, (_, i) => {
      const t = i / STEPS
      const half = sideHalfWidthAt(t, length, p) * sign
      const w = toWgs84(ae + (be - ae) * t + pe * half, an + (bn - an) * t + pn * half)
      return [w.lon, w.lat] as [number, number]
    })
  const ring = [...edge(1), ...edge(-1).reverse()]
  return {
    type: 'FeatureCollection',
    features: [
      { type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [ring] } },
    ],
  }
}

export interface SavedDrawn {
  /** A saved or public spot's id, or 'draft' or 'shared'. */
  spot: string
  line: number
  kind: 'saved' | 'draft' | 'shared' | 'public'
  a: LatLon
  b: LatLon
  /** In the spot being worked in. */
  working: boolean
  /** Pointed at from the list. */
  lit: boolean
}

/** Metres of ground round a spot's outermost anchors, so they sit inside its circle rather than on it. */
const SPOT_MARGIN = 15

/**
 * Each kept line, and a circle per spot covering all its anchors, for when the lines are too small
 * to see. The circle is centred on the box round the anchors, which needs a smaller radius than
 * their average would.
 */
export function savedFeatures(saved: SavedDrawn[]): GeoJSON.FeatureCollection {
  const props = (s: SavedDrawn) => ({ spot: s.spot, line: s.line, kind: s.kind, working: s.working, lit: s.lit })
  const spots = new Map<string, SavedDrawn[]>()
  for (const s of saved) spots.set(s.spot, [...(spots.get(s.spot) ?? []), s])
  return {
    type: 'FeatureCollection',
    features: [
      ...saved.map((s) => ({
        type: 'Feature' as const,
        properties: props(s),
        geometry: { type: 'LineString' as const, coordinates: [[s.a.lon, s.a.lat], [s.b.lon, s.b.lat]] },
      })),
      ...[...spots.values()].map((lines) => {
        const ends = lines.flatMap((l) => [l.a, l.b])
        const lats = ends.map((p) => p.lat)
        const lons = ends.map((p) => p.lon)
        const centre = { lat: (Math.min(...lats) + Math.max(...lats)) / 2, lon: (Math.min(...lons) + Math.max(...lons)) / 2 }
        const metres = Math.max(...ends.map((p) => spanGeometry(centre, p).length)) + SPOT_MARGIN
        // Web Mercator at MapLibre's 512-pixel tiles: the equator's length over the zoom-0 world width.
        const metresPerPixel0 = (40_075_016.686 * Math.cos((centre.lat * Math.PI) / 180)) / 512
        return {
          type: 'Feature' as const,
          properties: { ...props(lines[0]!), lit: lines.some((l) => l.lit), r0: metres / metresPerPixel0 },
          geometry: { type: 'Point' as const, coordinates: [centre.lon, centre.lat] },
        }
      }),
    ],
  }
}

export function lineFeature(a: LatLon, b: LatLon): GeoJSON.FeatureCollection {
  return {
    type: 'FeatureCollection',
    features: [
      {
        type: 'Feature',
        properties: {},
        geometry: { type: 'LineString', coordinates: [[a.lon, a.lat], [b.lon, b.lat]] },
      },
    ],
  }
}

/** The stretches of the planned line over its no-fall zones, as fractions of its span from A. */
export function noFallFeature({ a, b }: CustomPoints, zones: [number, number][]): GeoJSON.GeoJSON {
  if (!a || !b) return emptyCollection
  const at = (t: number) => [a.lon + (b.lon - a.lon) * t, a.lat + (b.lat - a.lat) * t]
  return {
    type: 'Feature',
    properties: {},
    geometry: { type: 'MultiLineString', coordinates: zones.map(([t0, t1]) => [at(t0), at(t1)]) },
  }
}
