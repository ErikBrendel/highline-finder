import { toWgs84 } from '../shared/geo.js'
import { OVERVIEW_CELL, type Filterable, type OverviewLine } from '../shared/overview.js'
import type { LineKind } from '../shared/types.js'
import type { Filters } from './urlState.js'

/** Whether a line passes the filters: the one rule for the lines and for the heat they become. */
export const passes = (l: Filterable, kinds: ReadonlySet<LineKind>, f: Filters): boolean =>
  kinds.has(l.kind) &&
  l.maxSagRatio >= f.minSag / 100 &&
  l.score >= f.minScore &&
  l.length >= f.minLength &&
  l.length <= f.maxLength &&
  l.exposure >= f.minExposure &&
  l.canopyBlockedFraction * 100 <= f.maxCanopy &&
  l.offLevelRatio * 100 <= f.maxOffLevel

export interface HeatSpot {
  lat: number
  lon: number
  weight: number
  /** How many lines it stands for. */
  lines: number
}

/**
 * How much the summed worth of the lines in one cell weighs on the map. Flattening off, because it is
 * long-tailed: a linear ramp leaves everything but the busiest spot invisible. The stops sit on what
 * the published lines come to: a median of 1 per cell, a ninetieth percentile of 6, a ninety-ninth
 * of 14, a ceiling of 30.
 */
const RAMP = [[0, 0.07], [1, 0.16], [6, 0.45], [14, 0.75], [30, 1]] as const

function weightOf(heat: number): number {
  const i = RAMP.findIndex(([at]) => heat < at)
  if (i < 0) return 1
  const [[fromHeat, from], [toHeat, to]] = [RAMP[i - 1]!, RAMP[i]!]
  return from + ((heat - fromHeat) / (toHeat - fromHeat)) * (to - from)
}

/** Lines to a cell that has any, roughly: what a line standing for others spreads them out by. */
const PER_CELL = 4

/** A poor line counts a tenth of a good one, over the scores the lines themselves are coloured by, see SCORE_COLOR. */
const worth = (score: number) => Math.min(1, Math.max(0.1, (score - 35) / 35))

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
  const cells = new Map<string, { heat: number; lines: number }>()
  const spots: HeatSpot[] = []
  for (const { e, n, score, lines: count } of lines) {
    const cell = `${Math.floor(e / OVERVIEW_CELL)}_${Math.floor(n / OVERVIEW_CELL)}`
    if (count > 1) {
      spots.push({ ...centreOf(cell), weight: (count / PER_CELL) * weightOf(PER_CELL * worth(score)), lines: count })
      continue
    }
    const { heat, lines } = cells.get(cell) ?? { heat: 0, lines: 0 }
    cells.set(cell, { heat: heat + worth(score), lines: lines + 1 })
  }
  for (const [cell, { heat, lines }] of cells) spots.push({ ...centreOf(cell), weight: weightOf(heat), lines })
  return spots
}
