import type { Candidate } from '../shared/types.js'

export const RESULTS_DIR = new URL('../../data/nationwide/', import.meta.url).pathname

/** What the nationwide search found in one chunk, as it lies in RESULTS_DIR. */
export interface ChunkResult {
  chunk: string
  zoom: number
  generatedAt: string
  /** Seconds each stage took. */
  seconds: Record<string, number>
  counts: { tiles: number; anchors: number; pairs: number; feasible: number; distinct: number }
  lines: Omit<Candidate, 'kind'>[]
}
