import { describe, expect, it } from 'vitest'
import { COVER_BUILDING, COVER_WATER, coverRuns } from './landcover.js'

describe('coverRuns', () => {
  it('groups each contiguous stretch of one class and ignores bare ground', () => {
    expect(coverRuns(Uint8Array.from([0, 1, 1, 0, 2, 2, 2, 0]))).toEqual([
      { from: 1, to: 2, kind: COVER_BUILDING },
      { from: 4, to: 6, kind: COVER_WATER },
    ])
  })

  it('splits adjacent stretches of different classes rather than merging them', () => {
    expect(coverRuns(Uint8Array.from([1, 2]))).toEqual([
      { from: 0, to: 0, kind: COVER_BUILDING },
      { from: 1, to: 1, kind: COVER_WATER },
    ])
  })
})
