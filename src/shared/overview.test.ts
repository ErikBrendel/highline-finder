import { describe, expect, it } from 'vitest'
import { allLinesFile, fewOf, fromColumns, OVERVIEW_CELL, toColumns, type OverviewLine } from './overview.js'

const CORNER = { minE: 416_000, minN: 5_832_000 }

const line = (over: Partial<OverviewLine> = {}): OverviewLine => ({
  e: 417_130, n: 5_833_900, score: 63.4, length: 212.3, exposure: 24.6,
  canopyBlockedFraction: 0.234, offLevelRatio: 0.0123, maxSagRatio: 0.0593, protected: true, lines: 1, ...over,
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

describe('the few lines standing for a square', () => {
  const many = Array.from({ length: 200 }, (_, i) => line({ score: 40 + (i % 50), length: 100 + i }))
  const longest = line({ score: 41, length: 480 })
  const few = fewOf([...many, longest])

  it('are few, and stand for all of them', () => {
    expect(few.length).toBeLessThanOrEqual(9)
    expect(few.reduce((sum, l) => sum + l.lines, 0)).toBeCloseTo(201)
  })

  it('keep the one line only a filter would find', () => {
    expect(few).toContainEqual(longest)
  })

  it('stand apart for the lines in protected areas', () => {
    const free = many.map((l) => ({ ...l, protected: false }))
    const open = fewOf([...many, ...free]).filter((l) => !l.protected)
    expect(open.reduce((sum, l) => sum + l.lines, 0)).toBeCloseTo(200)
  })

  it('leave a lonely line as it is', () => {
    const lonely = line({ e: 423_000 })
    expect(fewOf([...many, lonely])).toContainEqual(lonely)
  })
})

it('puts the squares of 64 km into one file, also west of zero', () => {
  expect(allLinesFile('52_729')).toBe('heat/6_91.json')
  expect(allLinesFile('-1_696')).toBe('heat/-1_87.json')
})
