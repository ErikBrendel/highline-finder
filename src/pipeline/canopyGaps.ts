import { latticeProjector, toWgs84 } from '../shared/geo.js'
import { Grid } from '../shared/grid.js'
import { boundsIn, readMap } from '../web/canopyMap.js'
import { readSurface } from '../web/sources.js'

/**
 * Forest the canopy map leaves out.
 *
 * Its files are nought where it has no data, exactly as on open ground, and say so nowhere: most of all
 * in a strip 1.5 km wide along 13.96° E, from Lusatia to the Baltic. ESA's land cover map
 * (WorldCover 2021, 10 m) says where trees stand, and the state's surface model how tall they are.
 */

const TREES = 10
const FILE_DEGREES = 3

/**
 * Metres. A block this size without a single tree on it, though this share of it is forest, is a gap:
 * even felled ground that big has a few left standing.
 */
const BLOCK = 250
const FOREST_SHARE = 0.25
const COVER_RES = 10

/** Metres, for the states without a surface model to read: an ordinary grown forest. */
const ASSUMED_HEIGHT = 20

const coverUrl = (lon: number, lat: number): string => {
  const corner = (v: number) => Math.floor(v / FILE_DEGREES) * FILE_DEGREES
  const east = corner(lon)
  const file = `N${String(corner(lat)).padStart(2, '0')}${east < 0 ? 'W' : 'E'}${String(Math.abs(east)).padStart(3, '0')}`
  return `https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/ESA_WorldCover_10m_2021_v200_${file}_Map.tif`
}

async function forestIn({ e0, n1, w: size }: Grid): Promise<(e: number, n: number) => boolean> {
  const n0 = n1 - size
  const to = latticeProjector((e, n) => {
    const { lat, lon } = toWgs84(e, n)
    return [lon, lat]
  }, e0, n0, size)
  const cover = await readMap(coverUrl, boundsIn(to, e0, n0, size))
  return (e, n) => cover(...to(e, n)) === TREES
}

/** The corners, by column and row, of the blocks without a single tree on them. */
function treelessBlocks(ground: Grid, surface: Grid): [number, number][] {
  const found: [number, number][] = []
  for (let row = 0; row < ground.h; row += BLOCK) {
    for (let col = 0; col < ground.w; col += BLOCK) {
      if (shareOf(col, row, 1, (c, r) => surface.at(c, r) === ground.at(c, r)) === 1) found.push([col, row])
    }
  }
  return found
}

/** The share of a block's cells that pass a test, looking at every `step`th. */
function shareOf(col: number, row: number, step: number, test: (c: number, r: number) => boolean): number {
  let passed = 0
  for (let r = row; r < row + BLOCK; r += step) {
    for (let c = col; c < col + BLOCK; c += step) if (test(c, r)) passed++
  }
  return passed / (BLOCK / step) ** 2
}

/** Puts the missing trees onto a square of 1 m cells, and says whether any were missing. */
export async function fillCanopyGaps(ground: Grid, surface: Grid): Promise<boolean> {
  const treeless = treelessBlocks(ground, surface)
  if (!treeless.length) return false
  const forest = await forestIn(ground)
  const forestAt = (col: number, row: number) => forest(ground.e0 + col + 0.5, ground.n1 - row - 0.5)
  if (!treeless.some(([col, row]) => shareOf(col, row, COVER_RES, forestAt) >= FOREST_SHARE)) return false

  const measured = Grid.filled(ground.w, ground.h, ground.e0, ground.n1, 1)
  await readSurface(measured)
  for (let i = 0; i < ground.data.length; i++) {
    const base = ground.data[i]!
    if (surface.data[i] !== base || !forestAt(i % ground.w, Math.floor(i / ground.w))) continue
    const top = measured.data[i]!
    surface.data[i] = Number.isNaN(top) ? base + ASSUMED_HEIGHT : Math.max(base, top)
  }
  return true
}
