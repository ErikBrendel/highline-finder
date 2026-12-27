import type { Candidate } from '../shared/types.js'
import type { ChunkResult } from './chunkResult.js'
import { dedupe } from './lines.js'
import { inState, STATE_NAMES } from './stateGround.js'

const KM = 1000

/** The best `keep` lines of every square kilometre, by where their middle is. Best first. */
export function bestPerKm2(lines: Candidate[], keep: number): Candidate[] {
  const taken = new Map<string, number>()
  return [...lines]
    .sort((x, y) => y.score - x.score || (x.id < y.id ? -1 : 1))
    .filter(({ a, b }) => {
      const cell = `${Math.floor((a.e + b.e) / 2 / KM)}_${Math.floor((a.n + b.n) / 2 / KM)}`
      const n = taken.get(cell) ?? 0
      taken.set(cell, n + 1)
      return n < keep
    })
}

/** Both ends in Germany: the terrain and the canopy go on across the border. */
const inGermany = ({ a, b }: Candidate): boolean =>
  [a, b].every(({ e, n }) => STATE_NAMES.some((name) => inState(name, e, n)))

/** The lines worth publishing out of what the chunks found: each once, in Germany, and only the best of an area. */
export function mergeChunks(results: ChunkResult[], dedupRadius: number, keepPerKm2: number): Candidate[] {
  const all = results.flatMap((r) => r.lines.map((l): Candidate => ({ ...l, kind: 'natural' })))
  return bestPerKm2(dedupe(all, dedupRadius).filter(inGermany), keepPerKm2)
}
