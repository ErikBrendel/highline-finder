import { toWgs84 } from '../shared/geo.js'
import { Grid, type Pos } from '../shared/grid.js'
import { TERRAIN_ZOOM, decodeTerrarium, fillTerrain, terrainTileUrl, type TileHeights } from '../shared/mapterhorn.js'
import { MEASURABLE, nearState } from './coverage.js'
import { t } from './i18n.js'
import { fetchIfThere, persistently } from './layers.js'

export const terrainAttribution = () =>
  `${t('Terrain: the state survey offices, via', 'Gelände: Landesvermessungsämter, über')} <a href="https://mapterhorn.com/attribution" target="_blank" rel="noreferrer">Mapterhorn</a>`

/** Decoded tiles held at once, a megabyte each. */
const HELD = 40
const held = new Map<string, Promise<Float32Array | null>>()

/**
 * Decoded in WebAssembly rather than on a canvas: browsers that guard against fingerprinting nudge the
 * lowest bit of what a canvas gives back, and here one step of green is a metre of height.
 */
async function read(url: string): Promise<Float32Array | null> {
  const [bytes, { default: decode }] = await Promise.all([
    persistently(() => fetchIfThere(url)),
    import('@jsquash/webp/decode.js'),
  ])
  return bytes && decodeTerrarium((await decode(bytes)).data, 4)
}

const tileHeights: TileHeights = (z, x, y) => {
  const url = terrainTileUrl(z, x, y)
  let job = held.get(url)
  if (job) return job
  job = read(url)
  job.catch(() => held.delete(url))
  held.set(url, job)
  if (held.size > HELD) held.delete(held.keys().next().value!)
  return job
}

/** Mapterhorn covers the world, but only here is it known to be a survey's fine model. */
export function measurable(e: number, n: number): boolean {
  const { lat, lon } = toWgs84(e, n)
  return MEASURABLE.some((name) => nearState(name, lon, lat))
}

/** Where only the heights are known: no buildings, roads, railways, water or protected areas. */
export function abroad(e: number, n: number): boolean {
  const { lat, lon } = toWgs84(e, n)
  return !nearState('Germany', lon, lat, 0) && measurable(e, n)
}

/** Metres a pixel covers at zoom 0 in the middle of Germany. */
const PIXEL_AT_0 = 49_000
/** Never finer than this, which is about 3 m a pixel. */
const ROUGH_ZOOM = 14

/** A whole square of ground read roughly, from the four tiles it takes at most. */
export async function roughGround(centre: Pos, halfSide: number): Promise<Grid> {
  const zoom = Math.min(ROUGH_ZOOM, Math.floor(Math.log2((512 * PIXEL_AT_0) / (2 * halfSide))))
  const res = PIXEL_AT_0 / 2 ** zoom
  const cells = Math.ceil((2 * halfSide) / res) + 2
  const reach = (cells * res) / 2
  const grid = Grid.filled(cells, cells, centre.e - reach, centre.n + reach, res)
  await fillTerrain(grid, 0, 0, cells, zoom, tileHeights)
  return grid
}

/** Fills one window of 1 m cells with the ground the search ran on. */
export const loadGround = (into: Grid): Promise<void> =>
  fillTerrain(into, 0, 0, into.w, TERRAIN_ZOOM, tileHeights)
