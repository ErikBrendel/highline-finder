import proj4, { type Converter } from 'proj4'

/**
 * Brandenburg geobasis rasters are EPSG:25833 (ETRS89 / UTM zone 33N) with DHHN2016 heights.
 * Tiles are 1 km squares named by the km values of their south-west corner, with the UTM zone
 * prefixed onto the easting: E 407000..408000 / N 5784000..5785000 is `33407-5784`.
 */
export const UTM33 =
  '+proj=utm +zone=33 +ellps=GRS80 +towgs84=0,0,0,0,0,0,0 +units=m +no_defs'

// Set up once: naming the two systems in every call has proj4 parse them every time.
const zone33 = proj4('EPSG:4326', UTM33)

export function toUtm33(lat: number, lon: number): [number, number] {
  const [e, n] = zone33.forward([lon, lat])
  return [e, n]
}

export function toWgs84(e: number, n: number): { lat: number; lon: number } {
  const [lon, lat] = zone33.inverse([e, n])
  return { lat, lon }
}

/**
 * The neighbouring zone, for the surveys west of 12 degrees east.
 *
 * Everything this project computes in is zone 33, because Brandenburg is. Saxony is too. Saxony-
 * Anhalt is not: Halle sits at 11.97 E, a few kilometres the wrong side of the line, and its survey
 * publishes in zone 32 accordingly. The two describe the same ground and disagree about what to
 * call it by hundreds of kilometres of easting, so a raster from one cannot be laid into a grid of
 * the other without being carried across.
 */
export const UTM32 =
  '+proj=utm +zone=32 +ellps=GRS80 +towgs84=0,0,0,0,0,0,0 +units=m +no_defs'
const zone32 = proj4('EPSG:4326', UTM32)

export function toUtm32(lat: number, lon: number): [number, number] {
  const [e, n] = zone32.forward([lon, lat])
  return [e, n]
}

export function utm32ToWgs84(e: number, n: number): { lat: number; lon: number } {
  const [lon, lat] = zone32.inverse([e, n])
  return { lat, lon }
}

/** The national grids surveys publish in. Britain's is a few metres off its official transformation. */
const GRIDS = {
  utm32: UTM32,
  utm33: UTM33,
  lambert93:
    '+proj=lcc +lat_0=46.5 +lon_0=3 +lat_1=49 +lat_2=44 +x_0=700000 +y_0=6600000 +ellps=GRS80 +towgs84=0,0,0,0,0,0,0 +units=m +no_defs',
  lv95:
    '+proj=somerc +lat_0=46.9524055555556 +lon_0=7.43958333333333 +k_0=1 +x_0=2600000 +y_0=1200000 +ellps=bessel +towgs84=674.374,15.056,405.346,0,0,0,0 +units=m +no_defs',
  laea:
    '+proj=laea +lat_0=52 +lon_0=10 +x_0=4321000 +y_0=3210000 +ellps=GRS80 +towgs84=0,0,0,0,0,0,0 +units=m +no_defs',
  bng:
    '+proj=tmerc +lat_0=49 +lon_0=-2 +k=0.9996012717 +x_0=400000 +y_0=-100000 +ellps=airy +towgs84=446.448,-125.157,542.06,0.15,0.247,0.842,-20.489 +units=m +no_defs',
}
export type GridName = keyof typeof GRIDS

const fromZone33 = Object.fromEntries(
  Object.entries(GRIDS).map(([name, grid]) => [name, proj4(UTM33, grid)]),
) as Record<GridName, Converter>

/** A point of this project's grid in another one, and back. */
export const toGrid = (grid: GridName, e: number, n: number) => fromZone33[grid].forward([e, n]) as [number, number]
export const fromGrid = (grid: GridName, x: number, y: number) => fromZone33[grid].inverse([x, y]) as [number, number]

/** Half the width of the Web Mercator square, in its own metres. */
export const MERCATOR_HALF = 20037508.342789244

export function toMercator(e: number, n: number): [number, number] {
  const { lat, lon } = toWgs84(e, n)
  return [(lon * MERCATOR_HALF) / 180, Math.log(Math.tan(((90 + lat) * Math.PI) / 360)) * 6378137]
}

/**
 * A coordinate mapping, sampled coarsely and interpolated between.
 *
 * Reprojecting a raster means asking where every destination cell falls in the source, and a window
 * is sixty-five thousand cells: proj4 answers about two hundred thousand a second, so doing it
 * honestly would cost a third of a second a window. Over a square a few hundred metres across the
 * mapping between two UTM zones is very nearly affine, so it is evaluated on a lattice -- a few
 * hundred calls -- and read off bilinearly in between. The residual over a 256 m window at a 16 m
 * lattice is well under a millimetre, against a source grid of one metre.
 */
export function latticeProjector(
  project: (e: number, n: number) => [number, number],
  e0: number,
  n0: number,
  size: number,
  steps = 16,
): (e: number, n: number) => [number, number] {
  const step = size / steps
  const xs = new Float64Array((steps + 1) * (steps + 1))
  const ys = new Float64Array(xs.length)
  for (let row = 0; row <= steps; row++) {
    for (let col = 0; col <= steps; col++) {
      const [x, y] = project(e0 + col * step, n0 + row * step)
      xs[row * (steps + 1) + col] = x
      ys[row * (steps + 1) + col] = y
    }
  }
  const side = steps + 1
  // No helper functions in here: tsx names each one anew on every call, which made this eight times
  // slower than the arithmetic in it.
  return (e, n) => {
    const fx = Math.min(steps - 1e-9, Math.max(0, (e - e0) / step))
    const fy = Math.min(steps - 1e-9, Math.max(0, (n - n0) / step))
    const cx = Math.floor(fx)
    const cy = Math.floor(fy)
    const tx = fx - cx
    const ty = fy - cy
    const i = cy * side + cx
    const w00 = (1 - tx) * (1 - ty)
    const w10 = tx * (1 - ty)
    const w01 = (1 - tx) * ty
    const w11 = tx * ty
    return [
      xs[i]! * w00 + xs[i + 1]! * w10 + xs[i + side]! * w01 + xs[i + side + 1]! * w11,
      ys[i]! * w00 + ys[i + 1]! * w10 + ys[i + side]! * w01 + ys[i + side + 1]! * w11,
    ]
  }
}

/**
 * What a metre of this grid is worth on the ground, at a given easting.
 *
 * A UTM grid is not a ruler. It is exact along two meridians either side of its centre and stretches
 * everywhere else, by the square of the distance from the middle -- 0.04 % short on the central
 * meridian, back to true near Leipzig, and 0.46 % long at Aachen. Brandenburg is close enough to the
 * middle that this was never worth saying; an anchor in the Eifel is 640 km from it, and a 300 m
 * span there measures 1.4 m longer on the grid than a tape would make it.
 *
 * From the easting alone and not from the longitude, because this is called once per candidate line
 * and a projection would not be. The series is the standard one in `x/R`, and against a Vincenty
 * geodesic it is within half a centimetre on a 300 m line anywhere in the country at any latitude
 * -- which is a hundred times finer than the error it removes, and about a thousandth of the error
 * in deciding by eye where an anchor goes.
 */
const K0 = 0.9996
/** Mean radius of curvature about German latitudes. The series is flat enough not to mind. */
const R = 6_381_000

export function pointScale(e: number): number {
  const x = (e - 500_000) / R
  return K0 * (1 + (x * x) / 2 + ((x * x * x * x) * 5) / 24)
}

/**
 * The distance between two points of this grid, in metres of ground rather than metres of grid.
 *
 * The one place the difference is allowed to matter. Everything else here works in grid metres and
 * should: a window is a square of the grid, a station is a fraction along a segment of it, and a
 * cell is a cell. What is physical is how long the line is -- which is what the webbing has to be,
 * what the sag is a fraction of, and what every station is labelled with.
 */
export function groundDistance(ae: number, an: number, be: number, bn: number): number {
  return Math.hypot(be - ae, bn - an) / pointScale((ae + be) / 2)
}

/** The kilometres a tile id names. The easting is negative west of about 9° E: `33-60-5560`. */
export function tileKm(id: string): [number, number] {
  const [, e, n] = /^33(-?\d+)-(\d+)$/.exec(id)!
  return [Number(e), Number(n)]
}

/** Every 1 km tile touching the given EPSG:25833 bounds. */
export function tilesForBounds(minE: number, minN: number, maxE: number, maxN: number): string[] {
  /**
   * The last tile the box reaches *into*, which is not the tile its upper edge sits on.
   *
   * A box ending exactly at 425000 does not touch tile 425, which starts there -- but flooring the
   * upper edge said it did, and added a whole spurious row. That went unnoticed while every box came
   * from a latitude/longitude rectangle and its edges landed on arbitrary reals. A superchunk's
   * edges are exact multiples of a kilometre by construction, so it hit the case on every side at
   * once: 11x11 tiles fetched for a 10x10 km square, one extra ring north and east.
   *
   * Harmless to the answer -- the extra tiles blit into a grid that does not extend over them, and
   * their anchors fall outside the area anyway -- but it is a city model fetched and a tile decoded
   * for each, and it drew a halo on the debug map that nobody asked for.
   */
  const upper = (v: number, from: number) => Math.max(from, Math.ceil(v / 1000) - 1)
  const ids: string[] = []
  const e0 = Math.floor(minE / 1000)
  const n0 = Math.floor(minN / 1000)
  for (let e = e0; e <= upper(maxE, e0); e++) {
    for (let n = n0; n <= upper(maxN, n0); n++) {
      ids.push(`33${e}-${n}`)
    }
  }
  return ids
}

/** Compass bearing in radians, 0 = north, increasing clockwise. */
export function bearingOf(dE: number, dN: number): number {
  const b = Math.atan2(dE, dN)
  return b < 0 ? b + 2 * Math.PI : b
}

export function sectorOf(bearing: number, sectorCount: number): number {
  return Math.floor((bearing / (2 * Math.PI)) * sectorCount) % sectorCount
}

export function oppositeBearing(bearing: number): number {
  return (bearing + Math.PI) % (2 * Math.PI)
}

/**
 * The EPSG:25833 bounding box of a latitude/longitude rectangle.
 *
 * The two are not the same shape: a lat/lon rectangle maps to a quadrilateral rotated by the grid
 * convergence, and this is the axis-aligned box around it -- slightly larger than the rectangle
 * asked for. That box, not the rectangle, is what the search actually confines anchors to, so it is
 * also what the map should draw when it claims to be showing an area of interest.
 */
export function utmBounds(a: { south: number; west: number; north: number; east: number }): {
  minE: number
  minN: number
  maxE: number
  maxN: number
} {
  const corners = [
    toUtm33(a.south, a.west),
    toUtm33(a.south, a.east),
    toUtm33(a.north, a.west),
    toUtm33(a.north, a.east),
  ]
  return {
    minE: Math.min(...corners.map((c) => c[0])),
    maxE: Math.max(...corners.map((c) => c[0])),
    minN: Math.min(...corners.map((c) => c[1])),
    maxN: Math.max(...corners.map((c) => c[1])),
  }
}
