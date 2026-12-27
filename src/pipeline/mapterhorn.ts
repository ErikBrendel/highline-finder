import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import sharp from 'sharp'
import { MERCATOR_HALF, latticeProjector, toMercator } from '../shared/geo.js'
import { Grid } from '../shared/grid.js'
import { ATTEMPTS, backoffMs } from './cache.js'
import type { Box } from './regions.js'

/**
 * Bare-earth terrain for any ground in Germany, from Mapterhorn's Web Mercator tiles.
 *
 * Mapterhorn republishes the state surveys' 1 m terrain models as one tile pyramid, so one loader
 * covers all sixteen states. A pixel at zoom 16 is about 0.75 m of ground here, at 14 about 3 m.
 */

const TILES = 'https://tiles.mapterhorn.com'
const CACHE_DIR = new URL('../../data/cache/mapterhorn/', import.meta.url).pathname
const SIDE = 512
const LANES = 12
/** Decoded tiles held at once, a megabyte each. */
const HELD = 400

/** The tile's bytes, or null where Mapterhorn has none. An empty file remembers that answer. */
async function tileBytes(z: number, x: number, y: number): Promise<Buffer | null> {
  const path = join(CACHE_DIR, `${z}_${x}_${y}.webp`)
  const cached = await readFile(path).catch(() => null)
  if (cached) return cached.byteLength ? cached : null

  let last: unknown
  for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
    if (attempt) await new Promise((r) => setTimeout(r, backoffMs(attempt - 1)))
    try {
      const res = await fetch(`${TILES}/${z}/${x}/${y}.webp`, { signal: AbortSignal.timeout(30_000) })
      if (!res.ok && res.status !== 404) throw new Error(`HTTP ${res.status}`)
      const bytes = res.ok ? Buffer.from(await res.arrayBuffer()) : Buffer.alloc(0)
      await writeFile(path, bytes)
      return res.ok ? bytes : null
    } catch (e) {
      last = e
    }
  }
  throw new Error(`terrain tile ${z}/${x}/${y}: ${last}`)
}

/** Terrarium encoding: a height as red * 256 + green + blue / 256, offset by 32768. */
export function decodeTerrarium(rgb: Uint8Array): Float32Array {
  const out = new Float32Array(rgb.length / 3)
  for (let i = 0, at = 0; i < out.length; i++, at += 3) {
    out[i] = rgb[at]! * 256 + rgb[at + 1]! + rgb[at + 2]! / 256 - 32768
  }
  return out
}

const held = new Map<string, Promise<Float32Array | null>>()

function tileHeights(z: number, x: number, y: number): Promise<Float32Array | null> {
  const key = `${z}_${x}_${y}`
  let job = held.get(key)
  if (job) return job
  job = tileBytes(z, x, y).then(async (bytes) =>
    bytes && decodeTerrarium(await sharp(bytes).removeAlpha().raw().toBuffer()),
  )
  held.set(key, job)
  if (held.size > HELD) held.delete(held.keys().next().value!)
  return job
}

/** Fills the cells of `grid` from (col0, row0) up to `cells` further along both axes. */
async function fillBlock(grid: Grid, col0: number, row0: number, cells: number, zoom: number): Promise<void> {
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

/** Terrain over `bounds` at `res` metres; `only` restricts it to those 1 km tiles, the rest is NaN. */
export async function loadMapterhorn(bounds: Box, res: number, zoom: number, only?: Set<string>): Promise<Grid> {
  await mkdir(CACHE_DIR, { recursive: true })
  const e0 = Math.floor(bounds.minE / res) * res
  const n1 = Math.ceil(bounds.maxN / res) * res
  const grid = Grid.shared(Math.ceil((bounds.maxE - e0) / res), Math.ceil((n1 - bounds.minN) / res), e0, n1, res)

  const cells = Math.ceil(1000 / res)
  const blocks: [number, number][] = []
  for (let row = 0; row < grid.h; row += cells) {
    for (let col = 0; col < grid.w; col += cells) {
      const e = Math.floor((e0 + (col + cells / 2) * res) / 1000)
      const n = Math.floor((n1 - (row + cells / 2) * res) / 1000)
      if (!only || only.has(`33${e}-${n}`)) blocks.push([col, row])
    }
  }
  await inLanes(blocks, LANES, ([col, row]) => fillBlock(grid, col, row, cells, zoom))
  return grid
}

export async function inLanes<T>(items: T[], lanes: number, work: (item: T) => Promise<void>): Promise<void> {
  const queue = items.values()
  await Promise.all(Array.from({ length: lanes }, async () => {
    for (const item of queue) await work(item)
  }))
}
