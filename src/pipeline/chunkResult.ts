import { promisify } from 'node:util'
import { gunzip, gzip } from 'node:zlib'
import type { Candidate } from '../shared/types.js'
import { persistently } from './persistently.js'
import { get, keysUnder, put } from './r2.js'

export const RESULTS_DIR = new URL('../../data/nationwide/', import.meta.url).pathname

/** What the nationwide search found in one chunk. */
export interface ChunkResult {
  searchVersion: number
  chunk: string
  zoom: number
  generatedAt: string
  /** Seconds each stage took. */
  seconds: Record<string, number>
  counts: { tiles: number; anchors: number; pairs: number; feasible: number; distinct: number }
  lines: Omit<Candidate, 'kind' | 'crossings'>[]
}

/**
 * Raise with every change that alters which lines the search finds or how it scores them, and add a
 * line here. Chunks stored under a lower number are outdated: still published, but searched again as
 * soon as a run names their state.
 *
 *   1  everything before results were numbered
 *   2  a road is measured along its own slope instead of at its highest point
 *   3  trees are read west of 9° E too
 *   4  forest the canopy map leaves out is filled in, only the most promising pairs are measured, and
 *      only publishable lines are refined
 *   5  anchors are thinned out the richer the ground is, and the sea is water
 */
export const SEARCH_VERSION = 5

/**
 * Where the results are kept between runs, so states can be searched one after the other. Another
 * country's have a folder of their own. The proxy serves neither.
 */
const folder = (country?: string) => (country ? `found-abroad/${country}/` : 'lines/found/')
const stored = (version: number, chunk: string, country?: string) => `${folder(country)}${version}/${chunk}.json.gz`

export async function storeResult(result: ChunkResult, country?: string): Promise<void> {
  const packed = await promisify(gzip)(JSON.stringify(result))
  await put(stored(result.searchVersion, result.chunk, country), packed, 'application/gzip', 'no-store')
}

/** Every chunk searched so far, with the newest version it was searched at. */
export async function storedChunks(country?: string): Promise<Map<string, number>> {
  const newest = new Map<string, number>()
  for (const key of await keysUnder(folder(country))) {
    const [, version, chunk] = /(\d+)\/([^/]+)\.json\.gz$/.exec(key)!
    newest.set(chunk!, Math.max(Number(version), newest.get(chunk!) ?? 0))
  }
  return newest
}

/** The newest result of a chunk. */
export const readStored = (chunk: string, version = SEARCH_VERSION, country?: string): Promise<ChunkResult> =>
  persistently(() => readNewest(chunk, version, country))

async function readNewest(chunk: string, version: number, country?: string): Promise<ChunkResult> {
  const packed = await get(stored(version, chunk, country))
  if (!packed && version > 1) return readNewest(chunk, version - 1, country)
  if (!packed) throw new Error(`no stored result of ${chunk}`)
  return JSON.parse((await promisify(gunzip)(packed)).toString('utf8')) as ChunkResult
}
