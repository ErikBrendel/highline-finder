import { describe, expect, it } from 'vitest'
import { DEFAULT_PARAMS } from '../pipeline/params.js'
import type { PlannedLine } from '../shared/plan.js'
import type { Metrics } from '../shared/scoring.js'
import type { Candidate } from '../shared/types.js'
import { DASH, lineFacts } from './facts.js'
import { COVER_NONE, COVER_WATER } from './landcover.js'

const p = DEFAULT_PARAMS
const measured = { ground: false, anchor: false }

const line = (m: Partial<Metrics> = {}, c: Partial<Candidate> = {}): PlannedLine => ({
  candidate: { length: 200, sag: 10, exposure: 40, offLevel: 1, offLevelRatio: 0.005, ...c } as Candidate,
  metrics: {
    clearanceMin: 5, clearanceMargin: 2, clearanceMarginAt: 100, clearanceMarginNeeded: p.minClearance,
    canopyClearanceMin: 5, canopyBlockedFraction: 0, crossingDeficit: 0, worstCrossing: -1, ...m,
  } as Metrics,
  noFall: [{ from: 0, to: 9 }, { from: 90, to: 110 }, { from: 196, to: 200 }],
  walk: 167,
  violations: [],
  penalty: 0,
})

const fact = (l: PlannedLine, label: string, missing = measured) =>
  lineFacts(l, null, p, missing).find((f) => f.label === label)

describe('lineFacts', () => {
  it('flags nothing on a clear line and says where a fall reaches the ground', () => {
    expect(lineFacts(line(), null, p, measured).filter((f) => f.flagged)).toEqual([])
    expect(fact(line(), 'No-fall zones')).toMatchObject({ value: '33 m', detail: '9 m at A, 20 m from 90 m, 4 m at B' })
  })

  it('names the place that falls short, not the lowest one', () => {
    // A metre over a lake is all that is asked there; the bank at the far end is what falls short.
    const overLake = line({ clearanceMin: 1.02, clearanceMargin: -0.65, clearanceMarginAt: 190 })
    expect(fact(overLake, 'Lowest clearance')).toMatchObject({
      value: '1.0 m', detail: '2.3 m at 190 m, search asks 3 m over ground', flagged: 'bad',
    })
  })

  it('flags a line that is more no-fall zone than walk', () => {
    expect(fact({ ...line(), walk: 99 }, 'No-fall zones')).toMatchObject({ value: '101 m', flagged: 'bad' })
  })

  it('flags trees, a steep line and a road that is too close', () => {
    const crossings = [{ d: 60, offset: 0, tier: 'street' }, { d: 90, offset: 0, tier: 'path' }] as Candidate['crossings']
    const l = line(
      { canopyBlockedFraction: 0.002, canopyClearanceMin: -0.3, crossingDeficit: 0.01, worstCrossing: 0, worstClearance: 10.99 },
      { offLevel: 30, offLevelRatio: 0.15, crossings },
    )
    expect(fact(l, 'Through trees')).toMatchObject({ value: '1 %', flagged: 'warn' })
    expect(fact(line({ canopyBlockedFraction: 0.31 }), 'Through trees')).toMatchObject({ flagged: 'bad' })
    expect(fact(l, 'Height difference')).toMatchObject({ value: '30.0 m', flagged: 'bad' })
    expect(fact(line({}, { offLevelRatio: 0.06 }), 'Height difference')).toMatchObject({ flagged: 'warn' })
    expect(fact(l, 'Over a street')).toMatchObject({
      value: '10.9 m', detail: 'at 60 m, search asks 11 m, 1 more crossed', flagged: 'bad',
    })
  })

  it('shows a dash for what was not measured', () => {
    const l = line({ canopyBlockedFraction: NaN, canopyClearanceMin: NaN, clearanceMin: NaN })
    const missing = { ground: true, anchor: true }
    for (const label of ['Through trees', 'Lowest clearance', 'No-fall zones', 'Height difference']) {
      expect(fact(l, label, missing)).toMatchObject({ value: DASH, flagged: false })
    }
  })

  it('counts the metres over water', () => {
    const cover = { kind: Uint8Array.from([COVER_NONE, COVER_WATER, COVER_WATER, COVER_NONE]), bare: new Float32Array(4) }
    expect(lineFacts(line(), cover, p, measured).find((f) => f.label === 'Over water')?.value).toBe('100 m')
  })
})
