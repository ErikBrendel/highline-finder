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
  /** The summed worth of the lines here: a poor one counts a tenth of a good one. */
  heat: number
}

/** Over the scores the lines themselves are coloured by, see SCORE_COLOR. */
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
  const cells = new Map<string, number>()
  for (const { e, n, score } of lines) {
    const cell = `${Math.floor(e / OVERVIEW_CELL)}_${Math.floor(n / OVERVIEW_CELL)}`
    cells.set(cell, (cells.get(cell) ?? 0) + worth(score))
  }
  return [...cells].map(([cell, heat]) => ({ ...centreOf(cell), heat }))
}
