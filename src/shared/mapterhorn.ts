import { MERCATOR_HALF, latticeProjector, toMercator } from './geo.js'
import type { Grid } from './grid.js'

/**
 * Bare-earth terrain for any ground in Germany, from Mapterhorn's Web Mercator tiles.
 *
 * Mapterhorn republishes the state surveys' 1 m terrain models as one tile pyramid, so one loader
 * covers all sixteen states. A pixel at zoom 16 is about 0.75 m of ground here, at 14 about 3 m.
 *
 * Shared, so that a line is measured in the browser against the ground it was found on. Fetching and
 * decoding a tile is all the two do differently.
 */

/** The finest zoom, which the search runs on and the browser measures against. */
export const TERRAIN_ZOOM = 16
const SIDE = 512

export const terrainTileUrl = (z: number, x: number, y: number): string =>
  `https://tiles.mapterhorn.com/${z}/${x}/${y}.webp`

/** A tile's heights, row by row from its north-west corner. Null where Mapterhorn has none. */
export type TileHeights = (z: number, x: number, y: number) => Promise<Float32Array | null>

/** Terrarium encoding: a height as red * 256 + green + blue / 256, offset by 32768. */
export function decodeTerrarium(pixels: Uint8Array | Uint8ClampedArray, channels: 3 | 4): Float32Array {
  const out = new Float32Array(pixels.length / channels)
  for (let i = 0, at = 0; i < out.length; i++, at += channels) {
    out[i] = pixels[at]! * 256 + pixels[at + 1]! + pixels[at + 2]! / 256 - 32768
  }
  return out
}

/** Fills the cells of `grid` from (col0, row0) up to `cells` further along both axes. */
export async function fillTerrain(
  grid: Grid, col0: number, row0: number, cells: number, zoom: number, tileHeights: TileHeights,
): Promise<void> {
  const { res } = grid
  const size = cells * res
  const e0 = grid.e0 + col0 * res
  const n0 = grid.n1 - row0 * res - size
  const perMetre = (SIDE * 2 ** zoom) / (2 * MERCATOR_HALF)
  const toPixel = latticeProjector(
    (e, n) => {
      const [x, y] = toMercator(e, n)
      return [(x + MERCATOR_HALF) * perMetre - 0.5, (MERCATOR_HALF - y) * perMetre - 0.5]
    },
    e0, n0, size,
  )
  const corners = [toPixel(e0, n0), toPixel(e0 + size, n0), toPixel(e0, n0 + size), toPixel(e0 + size, n0 + size)]
  const tileOf = (v: number) => Math.floor(v / SIDE)
  // Two pixels to spare, for the neighbour interpolation reads and the bow of a projected edge.
  const x0 = tileOf(Math.min(...corners.map((c) => c[0])) - 2)
  const x1 = tileOf(Math.max(...corners.map((c) => c[0])) + 2)
  const y0 = tileOf(Math.min(...corners.map((c) => c[1])) - 2)
  const y1 = tileOf(Math.max(...corners.map((c) => c[1])) + 2)

  const w = (x1 - x0 + 1) * SIDE
  const mosaic = new Float32Array(w * (y1 - y0 + 1) * SIDE).fill(NaN)
  const jobs: Promise<void>[] = []
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      jobs.push(tileHeights(zoom, x, y).then((heights) => {
        if (!heights) return
        for (let r = 0; r < SIDE; r++) {
          mosaic.set(heights.subarray(r * SIDE, (r + 1) * SIDE), ((y - y0) * SIDE + r) * w + (x - x0) * SIDE)
        }
      }))
    }
  }
  await Promise.all(jobs)

  for (let row = row0; row < Math.min(grid.h, row0 + cells); row++) {
    const n = grid.n1 - (row + 0.5) * res
    for (let col = col0; col < Math.min(grid.w, col0 + cells); col++) {
      const [px, py] = toPixel(grid.e0 + (col + 0.5) * res, n)
      const u = px - x0 * SIDE
      const v = py - y0 * SIDE
      const c = Math.floor(u)
      const r = Math.floor(v)
      const tx = u - c
      const ty = v - r
      const at = r * w + c
      grid.data[row * grid.w + col] =
        (mosaic[at]! * (1 - tx) + mosaic[at + 1]! * tx) * (1 - ty) +
        (mosaic[at + w]! * (1 - tx) + mosaic[at + w + 1]! * tx) * ty
    }
  }
}
