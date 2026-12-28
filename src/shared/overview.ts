import type { Candidate } from './types.js'

/**
 * The found lines as the zoomed-out map needs them: every line, reduced to roughly where it is and
 * what the filters read. The heat drawn from them is therefore always the lines that zooming in
 * shows, whatever the filters say.
 */
export type Filterable = Pick<
  Candidate,
  'kind' | 'length' | 'exposure' | 'score' | 'canopyBlockedFraction' | 'offLevelRatio' | 'maxSagRatio'
>

/** The middle of a line stands for it. */
export type OverviewLine = Filterable & { e: number; n: number }

/** How finely a line's middle is kept, in metres. */
export const OVERVIEW_CELL = 250

/** One square's lines, a column per value: that way the file compresses to about 6 bytes a line. */
export type OverviewColumns = number[][]

/** overview.json beside the squares: each square's own, so a square can be left out. */
export type SquareOverviews = Record<string, OverviewColumns>

interface Corner { minE: number; minN: number }

export const overviewOf = (l: Filterable & Record<'a' | 'b', { e: number; n: number }>): OverviewLine => ({
  kind: l.kind,
  length: l.length,
  exposure: l.exposure,
  score: l.score,
  canopyBlockedFraction: l.canopyBlockedFraction,
  offLevelRatio: l.offLevelRatio,
  maxSagRatio: l.maxSagRatio,
  e: (l.a.e + l.b.e) / 2,
  n: (l.a.n + l.b.n) / 2,
})

export function toColumns(lines: OverviewLine[], { minE, minN }: Corner): OverviewColumns {
  const rows = lines
    .map((l) => [
      Math.floor((l.e - minE) / OVERVIEW_CELL),
      Math.floor((l.n - minN) / OVERVIEW_CELL),
      Math.round(l.score),
      Math.round(l.length),
      Math.round(l.exposure),
      Math.round(l.canopyBlockedFraction * 100),
      Math.round(l.offLevelRatio * 1000),
      Math.round(l.maxSagRatio * 1000),
    ])
    .sort((p, q) => p[0]! - q[0]! || p[1]! - q[1]! || q[2]! - p[2]!)
  return Array.from({ length: 8 }, (_, column) => rows.map((row) => row[column]!))
}

export function fromColumns(columns: OverviewColumns, { minE, minN }: Corner): OverviewLine[] {
  const [x, y, score, length, exposure, blocked, offLevel, maxSag] = columns as
    [number[], number[], number[], number[], number[], number[], number[], number[]]
  return x.map((_, i) => ({
    kind: 'natural',
    e: minE + (x[i]! + 0.5) * OVERVIEW_CELL,
    n: minN + (y[i]! + 0.5) * OVERVIEW_CELL,
    score: score[i]!,
    length: length[i]!,
    exposure: exposure[i]!,
    canopyBlockedFraction: blocked[i]! / 100,
    offLevelRatio: offLevel[i]! / 1000,
    maxSagRatio: maxSag[i]! / 1000,
  }))
}
