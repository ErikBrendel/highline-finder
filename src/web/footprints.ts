import { fillPolygon, type Grid } from '../shared/grid.js'
import { blockKeysFor } from '../shared/osmBlocks.js'
import { BUILDING_BLOCK, decodeBuildings, type Footprint } from '../shared/osmBuildings.js'
import { blockIndex } from './blockIndex.js'
import { osmUrl } from './hosts.js'
import { fetchCached } from './tileCache.js'

/**
 * Buildings from OpenStreetMap, for the states whose own city model cannot be read here.
 *
 * What they give is where a building stands. How high it is comes from the survey's surface model
 * wherever there is one, and from the building's tags only where there is none.
 */

/** What a building without any height in OpenStreetMap is taken as, about two storeys and a roof. */
export const ASSUMED_HEIGHT = 10

const index = blockIndex('buildings/')
const blocks = new Map<string, Promise<Footprint[]>>()

function load(key: string): Promise<Footprint[]> {
  let job = blocks.get(key)
  if (job) return job
  job = index().then(async ({ version, blocks }) => {
    if (!blocks.has(key)) return []
    return decodeBuildings(key, new Uint8Array(await fetchCached(osmUrl(`buildings/${version}/${key}.bin`))))
  })
  job.catch(() => blocks.delete(key))
  blocks.set(key, job)
  return job
}

export async function footprintsIn(e0: number, n0: number, size: number): Promise<Footprint[]> {
  const keys = blockKeysFor(e0, n0, e0 + size, n0 + size, BUILDING_BLOCK)
  return (await Promise.all(keys.map(load))).flat()
}

/**
 * Draws footprints into a window's roofs, leaving any roof already there, and marks in `assumed`
 * the cells of buildings whose height nobody wrote down.
 */
export function rasteriseFootprints(footprints: Footprint[], ground: Grid, roof: Grid, assumed: Grid): void {
  const taken = roof.data.map((z) => (Number.isNaN(z) ? 0 : 1))
  for (const { ring, height } of footprints) {
    fillPolygon(ring, roof, (at) => {
      const top = ground.data[at]! + (height ?? ASSUMED_HEIGHT)
      if (taken[at] || Number.isNaN(top) || top <= roof.data[at]!) return
      roof.data[at] = top
      assumed.data[at] = height === null ? 1 : NaN
    })
  }
}
