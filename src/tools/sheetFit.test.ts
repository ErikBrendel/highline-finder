import { describe, expect, it } from 'vitest'
import { distance, fitSheet, type Pin, type XY } from './sheetFit.js'

/** A camera looking at the ground at an angle, as image pixels to metres. */
const truth = ([x, y]: XY): XY => {
  const w = 1 + 0.0002 * x - 0.0003 * y
  return [(0.3 * x + 0.05 * y - 100) / w, (0.04 * x - 0.28 * y + 90) / w]
}
const pin = (px: XY): Pin => ({ px, at: truth(px) })

describe('laying a sheet onto the ground', () => {
  it('recovers a tilted view from four pins', () => {
    const toGround = fitSheet([pin([50, 40]), pin([800, 60]), pin([760, 580]), pin([90, 610])], [])
    expect(distance(toGround([400, 300]), truth([400, 300]))).toBeLessThan(0.01)
  })

  it('takes the perspective from documented lengths where pins are few', () => {
    const pins = [pin([50, 40]), pin([800, 60]), pin([400, 580])]
    const known = ([[[100, 100], [700, 500]], [[700, 80], [120, 560]], [[60, 300], [780, 320]]] as [XY, XY][])
      .map(([a, b]) => ({ a, b, metres: distance(truth(a), truth(b)) }))
    const off = (toGround: (p: XY) => XY) => distance(toGround([700, 550]), truth([700, 550]))
    expect(off(fitSheet(pins, []))).toBeGreaterThan(5)
    expect(off(fitSheet(pins, known))).toBeLessThan(0.5)
  })
})
