import { promisify } from 'node:util'
import { gunzip, gzip } from 'node:zlib'
import type { Candidate } from '../shared/types.js'
import { linesUrl } from '../web/hosts.js'
import { keysUnder, put } from './r2.js'

export const RESULTS_DIR = new URL('../../data/nationwide/', import.meta.url).pathname

/** What the nationwide search found in one chunk: every distinct line. */
export interface ChunkResult {
  chunk: string
  zoom: number
  generatedAt: string
  /** Seconds each stage took. */
  seconds: Record<string, number>
  counts: { tiles: number; anchors: number; pairs: number; feasible: number; distinct: number }
  lines: Omit<Candidate, 'kind' | 'crossings'>[]
}

/**
 * Where the results are kept between runs, so states can be searched one after the other. Raise the
 * number when the search changes so much that old and new results should not be published together.
 */
const STORED = 'found/1'

export async function storeResult(result: ChunkResult): Promise<void> {
  const packed = await promisify(gzip)(JSON.stringify(result))
  await put(`lines/${STORED}/${result.chunk}.json.gz`, packed, 'application/gzip', 'no-store')
}

export async function storedChunks(): Promise<string[]> {
  return (await keysUnder(`lines/${STORED}/`)).map((key) => /([^/]+)\.json\.gz$/.exec(key)![1]!)
}

export async function readStored(chunk: string): Promise<ChunkResult> {
  const res = await fetch(linesUrl(`${STORED}/${chunk}.json.gz`))
  if (!res.ok) throw new Error(`stored result of ${chunk}: HTTP ${res.status}`)
  return JSON.parse((await promisify(gunzip)(await res.arrayBuffer())).toString('utf8')) as ChunkResult
}
