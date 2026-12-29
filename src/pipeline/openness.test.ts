import { describe, expect, it } from 'vitest'
import { scanAnchors } from './openness.js'
import { gridFrom } from './testing.js'
import { Grid } from '../shared/grid.js'
import { DEFAULT_PARAMS } from './params.js'
import { sectorOf } from '../shared/geo.js'
import type { Params } from '../shared/types.js'

const p: Params = DEFAULT_PARAMS

const EAST = sectorOf(Math.PI / 2, p.sectorCount)
const WEST = sectorOf((3 * Math.PI) / 2, p.sectorCount)

/** Nearest scanned anchor to a coordinate, or undefined if that point was rejected. */
function anchorAt(anchors: ReturnType<typeof scanAnchors>['anchors'], e: number, n: number) {
  return anchors.find((a) => Math.abs(a.e - e) <= 2.5 && Math.abs(a.n - n) <= 2.5)
}

/** Plateau at 50 m west of e=200, floor `depth` metres lower to the east. */
const cliff = (depth: number) => gridFrom(400, 400, (e) => (e < 200 ? 50 : 50 - depth))

describe('drop prefilter', () => {
  it('rejects flat terrain without considering any direction', () => {
    const r = scanAnchors(gridFrom(300, 300, () => 40), p)
    expect(r.scanned).toBeGreaterThan(1000)
    expect(r.passedDropTest).toBe(0)
    expect(r.anchors).toHaveLength(0)
  })

  it('measures the required drop from the attachment point, not the ground', () => {
    // The attachment sits aFrameMax up, so the terrain only has to fall minDropDepth - aFrameMax.
    const needed = p.minDropDepth - p.aFrameMax
    expect(scanAnchors(cliff(needed - 1), p).passedDropTest).toBe(0)
    expect(scanAnchors(cliff(needed + 1), p).passedDropTest).toBeGreaterThan(0)
  })

  it('only counts a drop inside dropSearchRadius', () => {
    // One pit, two radii: widening the search brings more of the plateau into range.
    const pit = cliff(20)
    const near = scanAnchors(pit, { ...p, dropSearchRadius: 25 })
    const wide = scanAnchors(pit, { ...p, dropSearchRadius: 75 })
    expect(near.passedDropTest).toBeGreaterThan(0)
    expect(near.passedDropTest).toBeLessThan(near.scanned)
    expect(wide.passedDropTest).toBeGreaterThan(near.passedDropTest)
  })
})

describe('directional scan', () => {
  it('opens only the sectors where the ground falls away', () => {
    const rim = anchorAt(scanAnchors(cliff(30), p).anchors, 197.5, 200)
    expect(rim).toBeDefined()
    expect(rim!.open[EAST]).toBe(1)
    expect(rim!.open[WEST]).toBe(0)
  })

  it('is blocked by an obstruction in front of a drop, unlike a plain slope test', () => {
    // Same cliff, but a wall sits between the anchor and the edge. The terrain still falls away to
    // the east, yet no line can leave in that direction.
    const walled = gridFrom(400, 400, (e) => {
      if (e >= 210 && e <= 214) return 62
      return e < 220 ? 50 : 20
    })
    expect(anchorAt(scanAnchors(walled, p).anchors, 197.5, 200)?.open[EAST] ?? 0).toBe(0)
  })

  it('can pass the drop test yet have no usable direction at all', () => {
    // A narrow slot deep enough to satisfy the omnidirectional test, with terrain either side of it
    // at anchor height. Nothing can leave this point, and the two stages disagreeing like this is
    // exactly what makes the directional scan worth running after the cheap one.
    const slot = gridFrom(400, 400, (e) => (e >= 215 && e <= 219 ? 40 : 50))
    const r = scanAnchors(slot, p)
    expect(r.passedDropTest).toBeGreaterThan(0)
    expect(r.anchors).toHaveLength(0)
  })

  it('keeps a steadily descending ramp open', () => {
    const slope = 0.5
    // The ramp has to out-fall the drop prefilter, or the point never reaches the directional scan
    // at all and this would be testing nothing.
    expect(slope).toBeGreaterThan((p.minDropDepth - p.aFrameMax) / p.dropSearchRadius)
    const ramp = gridFrom(400, 400, (e) => (e < 200 ? 50 : 50 - (e - 200) * slope))
    expect(anchorAt(scanAnchors(ramp, p).anchors, 202.5, 200)!.open[EAST]).toBe(1)
  })
})

describe('disc confirmation', () => {
  it('rejects a drop that only the square min window could reach', () => {
    // A pit placed diagonally, just past dropSearchRadius but inside the square window's corner.
    const r = p.dropSearchRadius
    const diag = Math.round(r * 0.8)
    const pit = gridFrom(300, 300, (e, n) =>
      e >= 150 + diag && n >= 150 + diag ? 30 : 50,
    )
    const corner = Math.hypot(diag, diag)
    expect(corner).toBeGreaterThan(r)
    expect(corner).toBeLessThan(r * Math.SQRT2)

    // The point at (150,150) sees the pit only in the square window's corner, not within the disc.
    const at150 = scanAnchors(pit, p).anchors.find(
      (a) => Math.abs(a.e - 152.5) <= 2.5 && Math.abs(a.n - 152.5) <= 2.5,
    )
    expect(at150).toBeUndefined()
  })

  it('records how far the terrain actually falls', () => {
    const rim = scanAnchors(cliff(20), p).anchors.find((a) => Math.abs(a.e - 197.5) <= 2.5)!
    // Attachment is aFrameMax above 50 m ground, floor at 30 m.
    expect(rim.dropDepth).toBeCloseTo(50 + p.aFrameMax - 30, 1)
  })
})

describe('the anchor lattice', () => {
  /**
   * The property that makes growing an area of interest additive: where the search looks is fixed
   * to the projection, so ground that was already covered is scanned at the same points as before.
   * Laying the lattice out from the region's own corner instead moved every anchor in Eberswalde
   * by 3 m when its west edge moved, which changed hundreds of lines nowhere near the new ground.
   */
  it('puts anchors at the same absolute coordinates whatever the region starts at', () => {
    // The same cliff seen by two grids whose left edges are 3 m apart -- not a multiple of the step.
    const terrain = (e: number) => (e < 200 ? 50 : 30)
    const wide = gridFrom(400, 400, (e) => terrain(e))
    const narrow = new Grid(new Float32Array(397 * 400), 397, 400, 3, 400, 1)
    for (let row = 0; row < 400; row++) {
      for (let col = 0; col < 397; col++) narrow.data[row * 397 + col] = terrain(col + 3 + 0.5)
    }

    const eastings = (g: Grid) =>
      [...new Set(scanAnchors(g, p).anchors.map((a) => a.e))].sort((x, y) => x - y)
    const fromWide = eastings(wide)
    const fromNarrow = eastings(narrow)
    expect(fromNarrow.length).toBeGreaterThan(0)
    // Every column the narrow grid scanned is one the wide grid scanned too, at the same easting.
    expect(fromWide).toEqual(expect.arrayContaining(fromNarrow))
    expect(fromWide.every((e) => (e - p.anchorStep / 2) % p.anchorStep === 0)).toBe(true)
  })
})

describe('anchor order', () => {
  /**
   * Load-bearing for the pair search, which decides who owns a pair from the index alone: `i < j`
   * has to mean "i is the southern anchor, or the western of two on the same row". Break this and
   * a chunked run silently drops the pairs whose first anchor lies outside the chunk.
   */
  it('emits anchors north-ascending, and east-ascending within a row', () => {
    const { anchors } = scanAnchors(cliff(20), p)
    expect(anchors.length).toBeGreaterThan(100)
    for (let i = 1; i < anchors.length; i++) {
      const [before, at] = [anchors[i - 1]!, anchors[i]!]
      expect(at.n > before.n || (at.n === before.n && at.e > before.e)).toBe(true)
    }
  })
})

describe('urban areas', () => {
  /** Flat plateau west of a cliff, with a slab standing on the plateau to act as a roof. */
  const withRoof = () => cliff(20)
  const roofAt = (e0: number, e1: number) => ({ covers: (e: number) => e >= e0 && e <= e1 })

  it('skips a point on a roof when no urban area covers it', () => {
    const g = withRoof()
    const roofs = roofAt(150, 199)
    const everywhere = scanAnchors(g, p, roofs)
    const nowhere = scanAnchors(g, p, roofs, { covers: () => false })
    expect(everywhere.skippedRoof).toBe(0)
    expect(nowhere.skippedRoof).toBeGreaterThan(0)
    // Skipped rather than searched: they never reach the drop test at all.
    expect(nowhere.scanned).toBe(everywhere.scanned)
    expect(nowhere.anchors.length).toBeLessThan(everywhere.anchors.length)
  })

  it('searches a roof that an urban area does cover, exactly as before', () => {
    const g = withRoof()
    const roofs = roofAt(150, 199)
    const open = scanAnchors(g, p, roofs)
    const covered = scanAnchors(g, p, roofs, { covers: () => true })
    expect(covered.skippedRoof).toBe(0)
    expect(covered.anchors.length).toBe(open.anchors.length)
  })

  it('leaves anchors off the roof alone', () => {
    // The ground west of the slab is not a roof, so no urban rule touches it.
    const g = withRoof()
    const roofs = roofAt(150, 199)
    const nowhere = scanAnchors(g, p, roofs, { covers: () => false })
    for (const a of nowhere.anchors) expect(a.e < 150 || a.e > 199).toBe(true)
  })
})

describe('crowded ground', () => {
  const scanned = (ground: Grid, perKm2: number, inAll: number, coarsest = 10) =>
    scanAnchors(ground, p, null, null, { perKm2, inAll, coarsest }).anchors

  it.each([0, 27, 45, 90])('keeps a few anchors all along an edge at %i°', (degrees) => {
    const [along, across] = [Math.sin((degrees * Math.PI) / 180), Math.cos((degrees * Math.PI) / 180)]
    const ground = gridFrom(600, 600, (e, n) => ((e - 300) * across - (n - 300) * along < 0 ? 50 : 20))
    const all = scanAnchors(ground, p).anchors
    const few = scanned(ground, 1, 1)
    expect(few.length).toBeLessThan(all.length / 4)
    for (let d = -200; d <= 200; d += 50) {
      const [e, n] = [300 + d * along, 300 + d * across]
      expect(few.some((a) => Math.hypot(a.e - e, a.n - n) < 75)).toBe(true)
    }
  })

  it('keeps the fewer the more crowded it is', () => {
    const kept = [1, 2, 3].map((times) => {
      const { passedDropTest } = scanAnchors(cliff(30), p)
      return scanned(cliff(30), passedDropTest / times, passedDropTest / times).length
    })
    expect(kept[1]).toBeLessThan(kept[0]!)
    expect(kept[2]).toBeLessThan(kept[1]!)
  })

  it('leaves every anchor of a crowded km² in empty surroundings, and the other way round', () => {
    const { anchors, passedDropTest } = scanAnchors(cliff(30), p)
    expect(scanned(cliff(30), 1, passedDropTest)).toEqual(anchors)
    expect(scanned(cliff(30), passedDropTest, 1)).toEqual(anchors)
  })
})
