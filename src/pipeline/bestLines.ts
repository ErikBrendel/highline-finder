import type { Candidate } from '../shared/types.js'
import type { ChunkResult } from './chunkResult.js'
import { KEEP_APART, KEEP_PER_KM2 } from './params.js'
import { inState, STATE_NAMES } from './stateGround.js'

const KM = 1000

type Ends = Pick<Candidate, 'a' | 'b'>

/** How far apart two lines are at the worse end, whichever way round fits better. */
export function apart(x: Ends, y: Ends): number {
  const d = (p: Ends['a'], q: Ends['a']) => Math.hypot(p.e - q.e, p.n - q.n)
  return Math.min(Math.max(d(x.a, y.a), d(x.b, y.b)), Math.max(d(x.a, y.b), d(x.b, y.a)))
}

/**
 * The best `keep` lines of every square kilometre by where their middle is, each at least `gap`
 * metres from every better one. Best first.
 *
 * Without the gap one good edge fills its square with a fan of nearly the same line: of the best
 * lines of the Brandenburg survey search, the top 20 had 56 % within 100 m, 40 with a gap have 98 %.
 *
 * `allowed` is asked last, because where Germany ends is the slowest question here.
 */
export function bestPerKm2(
  lines: Candidate[],
  keep: number,
  gap: number,
  allowed: (line: Candidate) => boolean = () => true,
): Candidate[] {
  const kept = new Map<string, Candidate[]>()
  const isNew = (line: Candidate, col: number, row: number): boolean => {
    for (let c = col - 1; c <= col + 1; c++) {
      for (let r = row - 1; r <= row + 1; r++) {
        if (kept.get(`${c}_${r}`)?.some((better) => apart(line, better) < gap)) return false
      }
    }
    return true
  }
  return [...lines]
    .sort((x, y) => y.score - x.score || (x.id < y.id ? -1 : 1))
    .filter((line) => {
      const col = Math.floor((line.a.e + line.b.e) / 2 / KM)
      const row = Math.floor((line.a.n + line.b.n) / 2 / KM)
      const cell = `${col}_${row}`
      const held = kept.get(cell) ?? []
      if (held.length >= keep || !isNew(line, col, row) || !allowed(line)) return false
      kept.set(cell, [...held, line])
      return true
    })
}

/** Both ends in Germany: the terrain and the canopy go on across the border. */
const inGermany = ({ a, b }: Candidate): boolean =>
  [a, b].every(({ e, n }) => STATE_NAMES.some((name) => inState(name, e, n)))

/** The lines of one chunk that can still be published once its neighbours are known. */
export const publishable = (lines: Candidate[]): Candidate[] =>
  bestPerKm2(lines, KEEP_PER_KM2, KEEP_APART, inGermany)

export const bestOfChunk = (result: ChunkResult): Candidate[] =>
  publishable(result.lines.map((l) => ({ ...l, kind: 'natural' })))

/** The lines worth publishing, out of each chunk's best. */
export const mergeBest = (chunks: Candidate[][]): Candidate[] => bestPerKm2(chunks.flat(), KEEP_PER_KM2, KEEP_APART)
