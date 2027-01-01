import { toWgs84 } from '../shared/geo.js'
import { OVERVIEW_CELL, type Filterable, type OverviewLine } from '../shared/overview.js'
import type { Filters } from './urlState.js'

/** Whether a line passes the filters: the one rule for the lines and for the heat they become. */
export const passes = (l: Filterable, f: Filters): boolean =>
  l.maxSagRatio >= f.minSag / 100 &&
  l.length >= f.minLength &&
  l.length <= f.maxLength &&
  l.exposure >= f.minExposure &&
  l.canopyBlockedFraction * 100 <= f.maxCanopy &&
  l.offLevelRatio * 100 <= f.maxOffLevel &&
  (!l.protected || f.protectedToo > 0)

export interface HeatSpot {
  lat: number
  lon: number
  weight: number
  /** How many lines it stands for. */
  lines: number
}

/**
 * How much a number of lines in one cell weighs on the map. Flattening off, because it is
 * long-tailed: a linear ramp leaves everything but the busiest spot invisible. The stops sit on what
 * the published lines come to: a median of 2 per cell, a ninetieth percentile of 7, a ninety-ninth
 * of 13, a ceiling of 35.
 */
const RAMP = [[0, 0.1], [2, 0.18], [7, 0.45], [13, 0.75], [35, 1]] as const

function weightOf(lines: number): number {
  const i = RAMP.findIndex(([at]) => lines < at)
  if (i < 0) return 1
  const [[fewer, from], [more, to]] = [RAMP[i - 1]!, RAMP[i]!]
  return from + ((lines - fewer) / (more - fewer)) * (to - from)
}

/** Lines to a cell that has any, roughly: what a line standing for others spreads them out by. */
const PER_CELL = 3

/** Kept, because projecting is nearly all the work and every filter change asks for the same cells. */
const centres = new Map<string, { lat: number; lon: number }>()

function centreOf(cell: string) {
  const known = centres.get(cell)
  if (known) return known
  const [x, y] = cell.split('_').map(Number) as [number, number]
  const centre = toWgs84((x + 0.5) * OVERVIEW_CELL, (y + 0.5) * OVERVIEW_CELL)
  centres.set(cell, centre)
  return centre
}

/** The lines summed up on a grid, so the map gets thousands of points rather than all of them. */
export function heatOf(lines: OverviewLine[]): HeatSpot[] {
  const cells = new Map<string, number>()
  const spots: HeatSpot[] = []
  for (const { e, n, lines: count } of lines) {
    const cell = `${Math.floor(e / OVERVIEW_CELL)}_${Math.floor(n / OVERVIEW_CELL)}`
    if (count > 1) {
      spots.push({ ...centreOf(cell), weight: (count / PER_CELL) * weightOf(PER_CELL), lines: count })
      continue
    }
    cells.set(cell, (cells.get(cell) ?? 0) + 1)
  }
  for (const [cell, lines] of cells) spots.push({ ...centreOf(cell), weight: weightOf(lines), lines })
  return spots
}
