import { toWgs84 } from '../shared/geo.js'
import { Grid } from '../shared/grid.js'
import { TERRAIN_ZOOM, decodeTerrarium, fillTerrain, terrainTileUrl, type TileHeights } from '../shared/mapterhorn.js'
import { nearState } from './coverage.js'
import { fetchIfThere, persistently } from './layers.js'

export const TERRAIN_ATTRIBUTION =
  'Terrain: the state survey offices, via <a href="https://mapterhorn.com/attribution" target="_blank" rel="noreferrer">Mapterhorn</a>'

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

/** Mapterhorn covers the world, but only here is it a survey's 1 m model. */
export function inGermany(e: number, n: number): boolean {
  const { lat, lon } = toWgs84(e, n)
  return nearState('Germany', lon, lat)
}

/** Fills one window of 1 m cells with the ground the search ran on. */
export const loadGround = (into: Grid): Promise<void> =>
  fillTerrain(into, 0, 0, into.w, TERRAIN_ZOOM, tileHeights)
