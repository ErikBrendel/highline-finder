import { describe, expect, it } from 'vitest'
import { planLine } from './plan.js'
import { Grid } from './grid.js'
import type { Pos } from './grid.js'
import type { Scene } from './scene.js'
import type { Crossing, RoadTier } from './types.js'
import type { Sampler } from './grid.js'
import { DEFAULT_PARAMS } from '../pipeline/params.js'
import { RIG_RATE } from './anchoring.js'
import { NO_FALL_MARGIN } from './scoring.js'

const p = DEFAULT_PARAMS

/**
 * Where on Earth the fixtures below sit: a patch of Brandenburg, in the grid everything here uses.
 *
 * It matters now that it did not used to. A line's length is a ground distance and a UTM grid is
 * not a ruler -- see `groundDistance` -- so a span measured at easting 150 is a span half a
 * thousand kilometres west of the country, where the grid stretches by a third of a per cent.
 * Every fixture is written in local metres from this corner, so the terrain builders and the
 * samplers stay as readable as they were.
 */
const E0 = 400_000
const N0 = 5_800_000
const at = (e: number, n: number) => ({ e: E0 + e, n: N0 + n })

/**
 * A flat plateau at 50 m with a canyon floor at `floor` between e=50 and e=250. `eastRim` lifts the
 * far side, which is what makes the A-frame do any work: with both rims level the choice of
 * attachment height is free.
 */
function terrain(floor: number, canopy = 0, eastRim = 50): { ground: Grid; surface: Grid } {
  const make = (fn: (e: number) => number) => {
    const g = Grid.filled(300, 300, E0, N0 + 300, 1)
    for (let row = 0; row < 300; row++) {
      for (let col = 0; col < 300; col++) g.data[row * 300 + col] = fn(col + 0.5)
    }
    return g
  }
  const base = (e: number) => (e >= 250 ? eastRim : e <= 50 ? 50 : floor)
  return { ground: make(base), surface: make((e) => base(e) + (e > 50 && e < 250 ? canopy : 0)) }
}

/** A scene whose city model puts a building under each of the given points and nowhere else. */
const roofsAt = (...points: Pos[]): Scene => ({
  roofs: { covers: (e, n) => points.some((q) => Math.hypot(q.e - e, q.n - n) < 2) },
})

describe('planLine', () => {
  const a = at(45, 150)
  const b = at(255, 150)

  it('measures a valid line and reports no violations', () => {
    const { ground, surface } = terrain(15)
    const r = planLine(a, b, ground, surface, p.sagRatio, p)!
    expect(r.violations).toEqual([])
    expect(r.candidate.id).toBe('custom')
    expect(r.candidate.length).toBeCloseTo(210, 0)
    expect(r.candidate.clearanceMin).toBeGreaterThanOrEqual(p.minClearance)
  })

  it('still returns a line that fails, with the reasons', () => {
    // A shallow dip: the sagging line runs into the ground and never gets high above it.
    const { ground, surface } = terrain(48)
    const r = planLine(a, b, ground, surface, p.sagRatio, p)!
    expect(r.candidate.length).toBeCloseTo(210, 0)
    expect(r.violations.length).toBeGreaterThan(0)
    expect(r.violations.join(' ')).toMatch(/clears the ground|off the ground/)
  })

  it('reports offlevel instead of refusing a mismatched pair', () => {
    // Rims 8 m apart in height, far beyond what a 1.5 m A-frame range can level out.
    const g = Grid.filled(300, 300, E0, N0 + 300, 1)
    for (let row = 0; row < 300; row++) {
      for (let col = 0; col < 300; col++) {
        const e = col + 0.5
        g.data[row * 300 + col] = e <= 50 ? 50 : e >= 250 ? 58 : 15
      }
    }
    const r = planLine(a, b, g, g, p.sagRatio, p)!
    expect(r.candidate.offLevel).toBeCloseTo(8 - p.aFrameMax, 1)
    expect(r.violations.join(' ')).toMatch(/offlevel/)
  })

  it('flags a span outside the length window without discarding it', () => {
    const { ground, surface } = terrain(15)
    const r = planLine(at(45, 150), at(75, 150), ground, surface, p.sagRatio, p)!
    expect(r.candidate.length).toBeCloseTo(30, 0)
    expect(r.violations.join(' ')).toMatch(/under the 50 m minimum/)
  })

  it('scores canopy the line passes through', () => {
    const { ground, surface } = terrain(15, 30)
    const r = planLine(a, b, ground, surface, p.sagRatio, p)!
    expect(r.candidate.canopyBlockedFraction).toBeGreaterThan(0)
    expect(r.candidate.canopyClearanceMin).toBeLessThan(0)
  })

  /**
   * Where no surface model exists the app hands planLine the terrain as the surface, so a canopy
   * figure computed from it is the terrain figure under another name. The test uses the same
   * grid twice on purpose: that is exactly what terrain.ts passes in two thirds of the country.
   */
  it('reports no canopy at all where no surface model covers the ground', () => {
    const { ground } = terrain(15, 30)
    const r = planLine(a, b, ground, ground, p.sagRatio, p, null, {}, { canopyKnown: false })!
    expect(r.candidate.canopyBlockedFraction).toBeNaN()
    expect(r.candidate.canopyClearanceMin).toBeNaN()
    expect(r.candidate.scoreParts.canopy).toBeNaN()
    // Unknown is not charged, so the line still scores on the four components that were measured.
    expect(Number.isFinite(r.candidate.score)).toBe(true)
  })

  it('raises no canopy fault where the canopy is unknown', () => {
    // Crowns reaching to within a few metres of the rims, which the sagging span runs through.
    const { ground, surface } = terrain(15, 36)
    const faults = (canopyKnown: boolean) =>
      planLine(a, b, ground, surface, p.sagRatio, p, null, {}, { canopyKnown })!.violations.join(' ')
    expect(faults(true)).toMatch(/inside canopy/)
    expect(faults(false)).not.toMatch(/inside canopy/)
  })

  it('measures no-fall zones where the line is too low, and walks the rest', () => {
    const { ground, surface } = terrain(15)
    const r = planLine(a, b, ground, surface, p.sagRatio, p)!
    // The rims run 5 m out from each anchor before the canyon drops away.
    expect(r.noFall).toHaveLength(2)
    expect(r.noFall[0]!.from).toBe(0)
    expect(r.noFall[0]!.to).toBeGreaterThan(5)
    expect(r.noFall[0]!.to).toBeLessThan(5 + NO_FALL_MARGIN + 1)
    expect(r.walk).toBeCloseTo(r.candidate.length - r.noFall.reduce((s, z) => s + z.to - z.from, 0), 1)
  })

  it('gives a hump midspan a zone of its own, and fails a line resting on it', () => {
    const humped = (top: number) => {
      const { ground, surface } = terrain(15)
      for (let row = 0; row < 300; row++) for (let col = 145; col < 155; col++) ground.data[row * 300 + col] = top
      return planLine(a, b, ground, surface, p.sagRatio, p)!
    }
    const close = humped(39)
    expect(close.noFall).toHaveLength(3)
    expect(close.violations).toEqual([])
    expect(humped(45).violations).toEqual(['intersects the ground'])
  })

  it('returns null where there is no elevation data', () => {
    const empty = Grid.filled(300, 300, E0, N0 + 300, 1)
    expect(planLine(a, b, empty, empty, p.sagRatio, p)).toBeNull()
  })

  it('rigs at the heights it is handed, and derives the offlevel from them', () => {
    const { ground, surface } = terrain(15)
    const r = planLine(a, b, ground, surface, p.sagRatio, p, { a: 0.5, b: 1.2 })!
    expect(r.candidate.a.aFrame).toBeCloseTo(0.5, 2)
    expect(r.candidate.b.aFrame).toBeCloseTo(1.2, 2)
    expect(r.candidate.offLevel).toBeCloseTo(0.7, 2)
  })

  /**
   * A height past what a carried frame reaches is a choice with a price, not a failure. Both ends
   * are raised together so the offlevel -- and with it every other charge -- stays where it was.
   */
  it('charges for a rig no A-frame reaches, rather than refusing it', () => {
    const { ground, surface } = terrain(15)
    const framed = planLine(a, b, ground, surface, p.sagRatio, p, { a: 1.5, b: 1.5 })!
    const raised = planLine(a, b, ground, surface, p.sagRatio, p, { a: 4.5, b: 4.5 })!
    expect(raised.violations).toEqual(framed.violations)
    // Nothing stands on this ground, so all 3 m past the frame is structure brought in, twice over.
    expect(raised.penalty - framed.penalty).toBeCloseTo(2 * 3 * RIG_RATE.brought, 4)
    expect(raised.candidate.score).toBeLessThan(framed.candidate.score)
  })

  /**
   * Canopy is read at the anchor, not along the span, so the trees have to be on the rims -- which
   * is where `terrain` does not put them, since its canopy is what a line flies *through*.
   */
  it('charges a climb far less than a mast, where there is a tree to climb', () => {
    const { ground } = terrain(15)
    const wooded = Grid.filled(300, 300, E0, N0 + 300, 1)
    for (let row = 0; row < 300; row++) {
      for (let col = 0; col < 300; col++) {
        const i = row * 300 + col
        wooded.data[i] = ground.data[i]! + (col + 0.5 <= 50 || col + 0.5 >= 250 ? 20 : 0)
      }
    }
    const at = { a: 8, b: 8 }
    const inWood = planLine(a, b, ground, wooded, p.sagRatio, p, at)!
    const inField = planLine(a, b, ground, ground, p.sagRatio, p, at)!
    expect(inWood.penalty).toBeLessThan(inField.penalty)
    // 8 m up a 20 m canopy is inside the trunk half. In the open the same 6.5 m past the frame is
    // a mast, at both ends -- and nothing else about the two lines differs.
    expect(inField.penalty - inWood.penalty).toBeCloseTo(
      2 * 6.5 * (RIG_RATE.brought - RIG_RATE.trunk),
      4,
    )
  })

  it('leaves out footpaths and cycle paths beside an anchor, but not streets', () => {
    const { ground, surface } = terrain(15)
    const cross = (tier: RoadTier, d: number): Crossing =>
      ({ d, from: d - 1, to: d + 1, offset: 0, kind: 'test', tier, onBridge: false })
    const crossings = [cross('path', 9), cross('street', 9), cross('path', 40), cross('path', 100), cross('cycle', 205), cross('path', 210.1)]
    const crossed = (from: Pos) =>
      planLine(from, b, ground, surface, p.sagRatio, p, null, { roads: { crossings: () => crossings } })!.candidate.crossings
    expect(crossed(a)).toEqual(crossings.slice(1, 4))
    // From 40 m further back the plateau under the line keeps the no-fall zone going past the path at 40 m.
    expect(crossed(at(5, 150))).toEqual([crossings[1], ...crossings.slice(3)])
  })

  it('takes the A-frame away from an anchor that stands on a roof', () => {
    // 1.2 m of difference between the rims, which is inside what an A-frame can absorb.
    const { ground, surface } = terrain(15, 0, 51.2)
    const level = planLine(a, b, ground, surface, p.sagRatio, p)!
    expect(level.candidate.offLevel).toBeCloseTo(0, 2)
    expect(level.candidate.kind).toBe('natural')

    const roofed = planLine(a, b, ground, surface, p.sagRatio, p, null, roofsAt(a))!
    expect(roofed.candidate.a.aFrame).toBe(0)
    // Nothing left to raise A with, so the difference the frame used to hide is now offlevel.
    expect(roofed.candidate.offLevel).toBeCloseTo(1.2, 1)
    expect(roofed.candidate.kind).toBe('urban')
    expect(roofed.violations).toEqual([])
  })

  it('calls a line between two roofs urban', () => {
    const { ground, surface } = terrain(15)
    const r = planLine(a, b, ground, surface, p.sagRatio, p, null, roofsAt(a, b))!
    expect(r.candidate.kind).toBe('urban')
    expect(r.candidate.a.aFrame).toBe(0)
    expect(r.candidate.b.aFrame).toBe(0)
  })

  /** A roof has nothing to climb, so every metre above it is structure somebody put there. */
  it('charges a rig above a roof at the brought-in rate, and calls it no violation', () => {
    const { ground, surface } = terrain(15)
    const at = (aFrame: number) =>
      planLine(a, b, ground, surface, p.sagRatio, p, { a: aFrame, b: 0 }, roofsAt(a))!
    const raised = at(1)
    expect(raised.violations).toEqual([])
    expect(raised.penalty - at(0).penalty).toBeCloseTo(RIG_RATE.brought, 4)
  })

  it('responds to the sag setting the same way the found candidates do', () => {
    const { ground, surface } = terrain(15)
    const tight = planLine(a, b, ground, surface, 0.05, p)!
    const loose = planLine(a, b, ground, surface, 0.09, p)!
    expect(loose.walk).toBeLessThan(tight.walk)
    expect(loose.candidate.sag).toBeGreaterThan(tight.candidate.sag)
  })
})


describe('planLine over ground the service has not covered', () => {
  /** Flat terrain with a hole punched through the middle of the span. */
  const from = (h: (e: number) => number): Sampler => {
    const local = (e: number) => h(e - E0)
    return { sample: local, nearest: local }
  }
  const flat = (e: number) => (e > 120 && e < 180 ? NaN : 50)
  const holed = (): Sampler => from(flat)

  const ends = [at(100, 100), at(200, 100)] as const

  it('refuses by default, which is what keeps the optimiser out of a gap', () => {
    const g = holed()
    expect(planLine(ends[0], ends[1], g, g, 0.05, p)).toBeNull()
  })

  it('measures the rest when asked, and leaves the gap visible in the profile', () => {
    const g = holed()
    const out = planLine(ends[0], ends[1], g, g, 0.05, p, null, {}, { tolerateGaps: true })
    expect(out).not.toBeNull()
    const holes = out!.candidate.profile!.ground.filter((v) => Number.isNaN(v)).length
    expect(holes).toBeGreaterThan(0)
    expect(holes).toBeLessThan(out!.candidate.profile!.ground.length)
  })

  it('reports figures from the measured ground rather than counting a gap as clear air', () => {
    // The same span with a wall standing in the part that is measured. If the gap were treated as
    // ground at zero, or skipped without dropping its weight, the wall would stop setting these.
    const walled = from((e: number) =>
      e > 120 && e < 180 ? NaN : e > 105 && e < 115 ? 95 : e > 103 && e < 197 ? 20 : 50)
    const deep = from((e: number) => (e > 120 && e < 180 ? NaN : e > 103 && e < 197 ? 20 : 50))
    const open = planLine(ends[0], ends[1], deep, deep, 0.05, p, null, {}, { tolerateGaps: true })!
    const blocked = planLine(ends[0], ends[1], walled, walled, 0.05, p, null, {}, { tolerateGaps: true })!
    expect(blocked.walk).toBeLessThan(open.walk)
    expect(blocked.candidate.score).toBeLessThan(open.candidate.score)
  })
})


describe('planLine with the anchors themselves unmeasured', () => {
  const from = (h: (e: number) => number): Sampler => {
    const local = (e: number) => h(e - E0)
    return { sample: local, nearest: local }
  }
  const ends = [at(100, 100), at(200, 100)] as const
  const tolerant = (g: Sampler) =>
    planLine(ends[0], ends[1], g, g, 0.05, p, null, {}, { tolerateGaps: true })

  it('refuses by default however much of the span is measured', () => {
    const g = from((e) => (e < 150 ? NaN : 50))
    expect(planLine(ends[0], ends[1], g, g, 0.05, p)).toBeNull()
    expect(tolerant(g)).not.toBeNull()
  })

  it('stands an unmeasured anchor level with the measured one', () => {
    // Only anchor A is missing; the ground under the rest sits at 50.
    const out = tolerant(from((e) => (e < 105 ? NaN : 50)))!
    expect(out.candidate.a.anchor).toBe(out.candidate.b.anchor)
    expect(out.candidate.offLevel).toBe(0)
    // The measured value is what the panel reports, so the guess cannot be read as a survey figure.
    expect(Number.isNaN(out.candidate.a.ground)).toBe(true)
    expect(out.candidate.b.ground).toBe(50)
  })

  it('stands both on the ground the span does cross, when only the middle is measured', () => {
    // Anchors blind; the middle of the span sits at 40, so that is the height to draw the line at.
    const out = tolerant(from((e) => (e < 120 || e > 180 ? NaN : 40)))!
    expect(out.candidate.a.anchor).toBe(out.candidate.b.anchor)
    // The A-frame is chosen on top of whatever it stands on, so the span sits a frame above 40.
    expect(out.candidate.a.anchor - 40).toBeGreaterThanOrEqual(0)
    expect(out.candidate.a.anchor - 40).toBeLessThanOrEqual(p.aFrameMax)
  })

  it('still draws a span when nothing anywhere is measured, and claims nothing about it', () => {
    const out = tolerant(from(() => NaN))!
    // Nothing to stand on anywhere, so sea level -- plus whatever frame it chose on top of it.
    expect(out.candidate.a.anchor).toBe(out.candidate.b.anchor)
    expect(out.candidate.a.anchor).toBeGreaterThanOrEqual(0)
    expect(out.candidate.a.anchor).toBeLessThanOrEqual(p.aFrameMax)
    expect(out.candidate.length).toBeCloseTo(100, 1)
    // Unknown, not fine: a zero here would read as a measurement that came out clear.
    expect(Number.isNaN(out.candidate.clearanceMin)).toBe(true)
    expect(Number.isNaN(out.candidate.exposure)).toBe(true)
    expect(Number.isNaN(out.candidate.score)).toBe(true)
  })
})
