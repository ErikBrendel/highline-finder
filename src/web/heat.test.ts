import { describe, expect, it } from 'vitest'
import { toUtm33 } from '../shared/geo.js'
import type { OverviewLine } from '../shared/overview.js'
import { heatOf, passes } from './heat.js'
import { FILTER_DEFAULTS } from './urlState.js'

const line = (over: Partial<OverviewLine> = {}): OverviewLine => ({
  kind: 'natural', e: 416_100, n: 5_832_100, score: 70, length: 200, exposure: 20,
  canopyBlockedFraction: 0.1, offLevelRatio: 0.01, maxSagRatio: 0.06, lines: 1, ...over,
})

describe('passes', () => {
  const all = new Set(['natural', 'urban'] as const)

  it('keeps every line while nothing is filtered', () => {
    expect(passes(line(), all, FILTER_DEFAULTS)).toBe(true)
  })

  it('drops a line for each filter it misses', () => {
    for (const miss of [
      { minScore: 71 }, { minLength: 210 }, { maxLength: 190 }, { minExposure: 21 },
      { maxCanopy: 9 }, { maxOffLevel: 0.9 }, { minSag: 6.5 },
    ]) expect(passes(line(), all, { ...FILTER_DEFAULTS, ...miss }), JSON.stringify(miss)).toBe(false)
    expect(passes(line(), new Set(['urban'] as const), FILTER_DEFAULTS)).toBe(false)
  })
})

describe('heatOf', () => {
  it('sums the lines of one cell in its middle, a poor one for less', () => {
    const [spot, ...rest] = heatOf([line(), line({ e: 416_120, score: 30 })])
    expect(rest).toEqual([])
    expect(spot!.weight).toBeCloseTo(0.16 + 0.1 * (0.45 - 0.16) / 5)
    expect(spot!.lines).toBe(2)
    const [e, n] = toUtm33(spot!.lat, spot!.lon)
    expect(e).toBeCloseTo(416_125, 0)
    expect(n).toBeCloseTo(5_832_125, 0)
  })

  it('weighs a line standing for others like the cells they would fill', () => {
    const filled = heatOf([0, 1, 2].flatMap((i) => Array.from({ length: 4 }, () => line({ e: 416_100 + i * 250 }))))
    const [spot] = heatOf([line({ lines: 12 })])
    expect(spot!.weight).toBeCloseTo(filled.reduce((sum, s) => sum + s.weight, 0))
    expect(spot!.lines).toBe(12)
  })

  it('keeps lines far apart separate', () => {
    expect(heatOf([line(), line({ e: 416_900 })])).toHaveLength(2)
  })
})
