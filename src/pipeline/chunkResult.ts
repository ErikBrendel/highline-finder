import { promisify } from 'node:util'
import { gunzip, gzip } from 'node:zlib'
import type { Candidate } from '../shared/types.js'
import { linesUrl } from '../web/hosts.js'
import { persistently } from './persistently.js'
import { keysUnder, put } from './r2.js'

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
 *
 * Not raised for the thinning of crowded anchors: the chunks searched before it are the more thorough.
 */
export const SEARCH_VERSION = 4

/** Where the results are kept between runs, so states can be searched one after the other. */
const stored = (version: number, chunk: string) => `found/${version}/${chunk}.json.gz`

export async function storeResult(result: ChunkResult): Promise<void> {
  const packed = await promisify(gzip)(JSON.stringify(result))
  await put(`lines/${stored(result.searchVersion, result.chunk)}`, packed, 'application/gzip', 'no-store')
}

/** Every chunk searched so far, with the newest version it was searched at. */
export async function storedChunks(): Promise<Map<string, number>> {
  const newest = new Map<string, number>()
  for (const key of await keysUnder('lines/found/')) {
    const [, version, chunk] = /found\/(\d+)\/([^/]+)\.json\.gz$/.exec(key)!
    newest.set(chunk!, Math.max(Number(version), newest.get(chunk!) ?? 0))
  }
  return newest
}

/** The newest result of a chunk. */
export const readStored = (chunk: string, version = SEARCH_VERSION): Promise<ChunkResult> =>
  persistently(() => readNewest(chunk, version))

async function readNewest(chunk: string, version: number): Promise<ChunkResult> {
  const res = await fetch(linesUrl(stored(version, chunk)))
  if (res.status === 404 && version > 1) return readNewest(chunk, version - 1)
  if (!res.ok) throw new Error(`stored result of ${chunk}: HTTP ${res.status}`)
  return JSON.parse((await promisify(gunzip)(await res.arrayBuffer())).toString('utf8')) as ChunkResult
}
