import { describe, expect, it } from 'vitest'
import { fromColumns, OVERVIEW_CELL, toColumns, type OverviewLine } from './overview.js'

const CORNER = { minE: 416_000, minN: 5_832_000 }

const line = (over: Partial<OverviewLine> = {}): OverviewLine => ({
  kind: 'natural', e: 417_130, n: 5_833_900, score: 63.4, length: 212.3, exposure: 24.6,
  canopyBlockedFraction: 0.234, offLevelRatio: 0.0123, maxSagRatio: 0.0593, ...over,
})

describe('overview columns', () => {
  it('keeps every filtered value to the step its slider has', () => {
    expect(fromColumns(toColumns([line()], CORNER), CORNER)).toEqual([line({
      e: 417_125, n: 5_833_875, score: 63, length: 212, exposure: 25,
      canopyBlockedFraction: 0.23, offLevelRatio: 0.012, maxSagRatio: 0.059,
    })])
  })

  it('keeps a line whose middle lies outside the square it is filed under', () => {
    const [back] = fromColumns(toColumns([line({ e: CORNER.minE - 100 })], CORNER), CORNER)
    expect(Math.abs(back!.e - (CORNER.minE - 100))).toBeLessThanOrEqual(OVERVIEW_CELL / 2)
  })
})
