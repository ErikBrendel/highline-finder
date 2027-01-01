import type { Candidate } from './types.js'

/**
 * The found lines as the zoomed-out map needs them: reduced to roughly where they are and what the
 * filters read, so that the heat drawn from them follows the filters.
 *
 * Two levels, both by 8 km square: a few lines of each, standing for the others, in one file for the
 * whole country, and every line in files of 64 km, for the ground in view once zoomed in.
 */
export type Filterable = Pick<
  Candidate,
  'length' | 'exposure' | 'score' | 'canopyBlockedFraction' | 'offLevelRatio' | 'maxSagRatio'
> & {
  /** Whether it has an anchor in a strictly protected area or passes over one. */
  protected: boolean
}

export interface OverviewLine extends Filterable {
  /** Its middle. */
  e: number
  n: number
  /** How many lines it stands for, itself included. */
  lines: number
}

/** How finely a line's middle is kept, in metres. */
export const OVERVIEW_CELL = 250

/** One square's lines, a column per value: that way the file compresses to about 6 bytes a line. */
export type OverviewColumns = number[][]

/** An overview file: each square's own. */
export type SquareOverviews = Record<string, OverviewColumns>

interface Corner { minE: number; minN: number }

export const overviewOf = (l: Filterable & Record<'a' | 'b', { e: number; n: number }>): OverviewLine => ({
  length: l.length,
  exposure: l.exposure,
  score: l.score,
  canopyBlockedFraction: l.canopyBlockedFraction,
  offLevelRatio: l.offLevelRatio,
  maxSagRatio: l.maxSagRatio,
  protected: l.protected,
  e: (l.a.e + l.b.e) / 2,
  n: (l.a.n + l.b.n) / 2,
  lines: 1,
})

/** The file of the whole country, and the one holding every line of a square. */
export const FEW_LINES = 'heat.json'
const FILE_SQUARES = 8
export function allLinesFile(square: string): string {
  const [x, y] = square.split('_').map((v) => Math.floor(Number(v) / FILE_SQUARES))
  return `heat/${x}_${y}.json`
}

const FEW_CELL = 4000
const FEW_SPREAD = 4

/**
 * A few of a square's lines: of every 4 km the extremes the filters ask for, so that hardly a filter
 * empties a place here that has a line passing it, and some spread evenly over the scores, which
 * stand for the rest. Those in protected areas apart, since the map hides them unless asked.
 */
export function fewOf(lines: OverviewLine[]): OverviewLine[] {
  const cells = new Map<string, OverviewLine[]>()
  for (const line of lines) {
    const cell = `${Math.floor(line.e / FEW_CELL)}_${Math.floor(line.n / FEW_CELL)}_${line.protected}`
    if (cells.has(cell)) cells.get(cell)!.push(line)
    else cells.set(cell, [line])
  }
  return [...cells.values()].flatMap((held) => {
    const most = (value: (l: OverviewLine) => number) => held.reduce((best, l) => (value(l) > value(best) ? l : best))
    const extremes = new Set([
      most((l) => l.score),
      most((l) => l.length),
      most((l) => l.exposure),
      most((l) => l.maxSagRatio),
      most((l) => -l.canopyBlockedFraction),
    ])
    const rest = held.filter((l) => !extremes.has(l)).sort((a, b) => a.score - b.score)
    const count = Math.min(FEW_SPREAD, rest.length)
    const spread = Array.from({ length: count }, (_, i) => ({
      ...rest[Math.floor(((i + 0.5) * rest.length) / count)]!,
      lines: rest.length / count,
    }))
    return [...extremes, ...spread]
  })
}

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
      Math.round(l.lines),
      Number(l.protected),
    ])
    .sort((p, q) => p[0]! - q[0]! || p[1]! - q[1]! || q[2]! - p[2]!)
  return Array.from({ length: 10 }, (_, column) => rows.map((row) => row[column]!))
}

export function fromColumns(columns: OverviewColumns, { minE, minN }: Corner): OverviewLine[] {
  const [x, y, score, length, exposure, blocked, offLevel, maxSag, count, guarded] = columns as
    [number[], number[], number[], number[], number[], number[], number[], number[], number[], (number[] | undefined)]
  return x.map((_, i) => ({
    e: minE + (x[i]! + 0.5) * OVERVIEW_CELL,
    n: minN + (y[i]! + 0.5) * OVERVIEW_CELL,
    score: score[i]!,
    length: length[i]!,
    exposure: exposure[i]!,
    canopyBlockedFraction: blocked[i]! / 100,
    offLevelRatio: offLevel[i]! / 1000,
    maxSagRatio: maxSag[i]! / 1000,
    lines: count[i]!,
    protected: guarded?.[i] === 1,
  }))
}
