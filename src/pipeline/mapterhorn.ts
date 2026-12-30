import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import sharp from 'sharp'
import { Grid } from '../shared/grid.js'
import { decodeTerrarium, fillTerrain, terrainTileUrl } from '../shared/mapterhorn.js'
import type { Box } from './chunks.js'

const CACHE_DIR = new URL('../../data/cache/mapterhorn/', import.meta.url).pathname
const LANES = 12
/** Decoded tiles held at once, a megabyte each. */
const HELD = 400
/** A little over four minutes of tolerance per tile. */
const ATTEMPTS = 8
const backoffMs = (attempt: number) => Math.min(60_000, 5_000 * 2 ** attempt)

/** The tile's bytes, or null where Mapterhorn has none. An empty file remembers that answer. */
async function tileBytes(z: number, x: number, y: number): Promise<Buffer | null> {
  const path = join(CACHE_DIR, `${z}_${x}_${y}.webp`)
  const cached = await readFile(path).catch(() => null)
  if (cached) return cached.byteLength ? cached : null

  let last: unknown
  for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
    if (attempt) await new Promise((r) => setTimeout(r, backoffMs(attempt - 1)))
    try {
      const res = await fetch(terrainTileUrl(z, x, y), { signal: AbortSignal.timeout(30_000) })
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

const held = new Map<string, Promise<Float32Array | null>>()

function tileHeights(z: number, x: number, y: number): Promise<Float32Array | null> {
  const key = `${z}_${x}_${y}`
  let job = held.get(key)
  if (job) return job
  job = tileBytes(z, x, y).then(async (bytes) =>
    bytes && decodeTerrarium(await sharp(bytes).removeAlpha().raw().toBuffer(), 3),
  )
  held.set(key, job)
  if (held.size > HELD) held.delete(held.keys().next().value!)
  return job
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
  await inLanes(blocks, LANES, ([col, row]) => fillTerrain(grid, col, row, cells, zoom, tileHeights))
  return grid
}

export async function inLanes<T>(items: T[], lanes: number, work: (item: T) => Promise<void>): Promise<void> {
  const queue = items.values()
  await Promise.all(Array.from({ length: lanes }, async () => {
    for (const item of queue) await work(item)
  }))
}
