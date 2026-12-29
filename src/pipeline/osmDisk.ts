import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { RoofMask } from '../shared/anchoring.js'
import { fillPolygon, type Grid } from '../shared/grid.js'
import { blockKeysFor } from '../shared/osmBlocks.js'
import { BUILDING_BLOCK, decodeBuildings } from '../shared/osmBuildings.js'
import { ASSUMED_HEIGHT } from '../web/footprints.js'
import { inLanes } from './mapterhorn.js'
import { persistently } from './persistently.js'
import { get } from './r2.js'
import type { Box } from './regions.js'

/**
 * The published OpenStreetMap blocks on disk, for a machine that did not build them.
 *
 * What `npm run osm` built locally is used as it is; only blocks that are missing are fetched.
 */

const ROADS = { dir: new URL('../../data/osm/', import.meta.url).pathname, folder: '', side: undefined }
const BUILDINGS = {
  dir: new URL('../../data/osm-buildings/', import.meta.url).pathname,
  folder: 'buildings/',
  side: BUILDING_BLOCK,
}

async function download(path: string): Promise<Buffer> {
  const bytes = await persistently(() => get(`osm/${path}`))
  if (!bytes) throw new Error(`${path} is not in the bucket`)
  return bytes
}

/** The blocks of one product that `bbox` touches and that hold anything, by key. */
async function blocksFor(product: typeof ROADS | typeof BUILDINGS, bbox: Box): Promise<Map<string, Buffer>> {
  const { dir, folder, side } = product
  const kept = async (name: string) => {
    const path = join(dir, name)
    const cached = await readFile(path).catch(() => null)
    if (cached) return cached
    const bytes = await download(folder + name)
    await writeFile(path, bytes)
    return bytes
  }
  await mkdir(dir, { recursive: true })
  const index = JSON.parse((await kept('index.json')).toString('utf8')) as { version: string; blocks: string[] }
  await mkdir(join(dir, index.version), { recursive: true })
  const present = new Set(index.blocks)
  const keys = blockKeysFor(bbox.minE, bbox.minN, bbox.maxE, bbox.maxN, side).filter((k) => present.has(k))
  const out = new Map<string, Buffer>()
  await inLanes(keys, 8, async (key) => {
    out.set(key, await kept(`${index.version}/${key}.bin`))
  })
  return out
}

/** Makes sure `loadRoads` finds every block it will ask for. */
export async function ensureRoads(bbox: Box): Promise<void> {
  await blocksFor(ROADS, bbox)
}

/** Raises the ground onto OpenStreetMap's buildings, in place, and says where it did. */
export async function raiseOntoFootprints(ground: Grid, bbox: Box): Promise<RoofMask> {
  const mask = RoofMask.sharedFor(ground)
  for (const [key, bytes] of await blocksFor(BUILDINGS, bbox)) {
    for (const { ring, height } of decodeBuildings(key, bytes)) {
      fillPolygon(ring, ground, (at) => {
        if (mask.mark(at)) ground.data[at]! += height ?? ASSUMED_HEIGHT
      })
    }
  }
  return mask
}
