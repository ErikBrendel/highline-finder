import { describe, expect, it } from 'vitest'
import { overlay, polyline, type Seg } from './segments.js'
import { COVER, COVER_RGB, CUT_RGB, colorsOf, coverOf, drape, extentOf, fillGaps, fineSquaresAround, groundAround, meshOf, normalsOf, samplePatch, withFineGround, standingHeight, type Readers } from './terrainMesh.js'

const centre = { e: 400_000, n: 5_785_000 }

/** Flat bare ground everywhere, with whatever else the test wants layered on. */
const flat = (over: Partial<Readers> = {}): Readers => ({
  ground: () => 50,
  surface: () => 50,
  building: () => false,
  water: () => false,
  ...over,
})

describe('samplePatch', () => {
  it('spans the square it was asked for, north at row 0', () => {
    const seen: [number, number][] = []
    samplePatch(centre, 100, 3, flat({ ground: (e, n) => (seen.push([e, n]), 50) }))
    expect(seen[0]).toEqual([centre.e - 100, centre.n + 100])
    expect(seen[2]).toEqual([centre.e + 100, centre.n + 100])
    expect(seen[8]).toEqual([centre.e + 100, centre.n - 100])
  })

  it('reports the measured fraction and the range of what it saw', () => {
    // Half the square unsurveyed, the rest a ramp from 10 to 30.
    const patch = samplePatch(centre, 100, 3, flat({
      ground: (e) => (e < centre.e ? NaN : 10 + (e - centre.e) / 5),
      surface: (e) => (e < centre.e ? NaN : 10 + (e - centre.e) / 5),
    }))
    expect(patch.measured).toBeCloseTo(2 / 3)
    expect(patch.low).toBe(10)
    expect(patch.high).toBe(30)
  })

  it('takes the higher of bare earth and surface, so a roof is never buried', () => {
    const patch = samplePatch(centre, 10, 2, flat({ ground: () => 50, surface: () => 48 }))
    expect([...patch.height]).toEqual([50, 50, 50, 50])
  })
})

describe('cover', () => {
  const classOf = (over: Partial<Readers>) => samplePatch(centre, 10, 2, flat(over)).cover[0]

  it('calls a building a building whatever else is true of it', () => {
    expect(classOf({ building: () => true, water: () => true, surface: () => 60 })).toBe(
      COVER.building,
    )
  })

  it('needs two metres of something before it is canopy rather than noise', () => {
    expect(classOf({ surface: () => 51.9 })).toBe(COVER.ground)
    expect(classOf({ surface: () => 52 })).toBe(COVER.canopy)
  })

  it('calls open water water', () => {
    expect(classOf({ water: () => true })).toBe(COVER.water)
  })
})

describe('normalsOf', () => {
  it('points up from a slope, leaning downhill', () => {
    const slope = { ground: (e: number) => 50 + (e - centre.e), surface: (e: number) => 50 + (e - centre.e) }
    const [x, y, z] = normalsOf(meshOf(samplePatch(centre, 10, 3, flat(slope)))).slice(12, 15)
    expect(x).toBeCloseTo(-Math.SQRT1_2)
    expect(y).toBeCloseTo(Math.SQRT1_2)
    expect(z).toBeCloseTo(0)
  })
})

describe('meshOf', () => {
  it('makes two triangles a cell and centres the patch on the origin', () => {
    const mesh = meshOf(samplePatch(centre, 100, 3, flat()))
    // 2x2 cells, six indices each.
    expect(mesh.indices).toHaveLength(24)
    expect(mesh.positions[0]).toBe(-100)
    expect(mesh.positions[2]).toBe(-100)
    // The far corner of the last vertex, and north is negative Z so row 0 was the -Z edge.
    expect(mesh.positions[8 * 3]).toBe(100)
    expect(mesh.positions[8 * 3 + 2]).toBe(100)
  })

  it('drops every cell touching ground nobody measured, rather than interpolating over it', () => {
    // Unmeasured ground is NaN in both readings, since neither reader has anything to give there.
    const blank = (at: number) => {
      const patch = samplePatch(centre, 100, 3, flat())
      patch.height[at] = NaN
      patch.ground[at] = NaN
      return patch
    }
    // One missing corner, which is a corner of exactly one of the four cells.
    expect(meshOf(blank(0)).indices).toHaveLength(18)
    // A missing centre belongs to all four.
    expect(meshOf(blank(4)).indices).toHaveLength(0)
  })

  it('measures height from the datum and leaves the other two axes alone', () => {
    const patch = samplePatch(centre, 100, 3, flat({ ground: () => 40, surface: () => 40 }))
    const [raw, floored] = [meshOf(patch), meshOf(patch, patch.low)]
    expect(raw.positions[1]).toBe(40)
    expect(floored.positions[1]).toBe(0)
    expect(floored.positions[0]).toBe(raw.positions[0])
    expect(floored.positions[2]).toBe(raw.positions[2])
  })
})

describe('fillGaps', () => {
  it('draws the stand-in ground as sketch only, and what was measured as it was', () => {
    const west = (h: number) => (e: number) => (e < centre.e ? NaN : h)
    const patch = samplePatch(centre, 100, 3, flat({ ground: west(50), surface: west(50) }))
    fillGaps(patch, () => 20)
    expect([...patch.height]).toEqual([20, 50, 50, 20, 50, 50, 20, 50, 50])
    expect([patch.low, patch.high]).toEqual([20, 50])

    const cells = (layer: 'solid' | 'sketch') => {
      const { indices, positions } = meshOf(patch, 0, layer)
      return [...indices].map((i) => positions[i * 3]!)
    }
    expect(Math.min(...cells('solid'))).toBe(0)
    expect(Math.max(...cells('sketch'))).toBe(0)
    expect([cells('solid').length, cells('sketch').length]).toEqual([12, 12])
  })
})

/**
 * Land cover outside Brandenburg is fetched while the view is already on screen, so the ground is
 * drawn brown and repainted when the lakes arrive. Repainting must not mean reading the heights
 * again -- that is a quarter of a million samples for a colour change.
 */
describe('coverOf', () => {
  const patch = samplePatch(centre, 10, 3, flat())

  it('finds what was not there when the heights were read', () => {
    expect([...patch.cover]).toEqual([0, 0, 0, 0, 0, 0, 0, 0, 0])
    const wet = coverOf(patch, { building: () => false, water: () => true })
    expect([...wet]).toEqual(Array(9).fill(COVER.water))
  })

  it('walks the same grid, so a colour lands on the point it was read for', () => {
    const seen: [number, number][] = []
    coverOf(patch, { building: () => false, water: (e, n) => (seen.push([e, n]), false) })
    // Row 0 is the north edge and column 0 the west one, exactly as samplePatch reads them.
    expect(seen[0]).toEqual([centre.e - 10, centre.n + 10])
    expect(seen[8]).toEqual([centre.e + 10, centre.n - 10])
  })

  it('still knows canopy from the heights it already has', () => {
    const trees = samplePatch(centre, 10, 2, flat({ ground: () => 50, surface: () => 60 }))
    const again = coverOf(trees, { building: () => false, water: () => false })
    expect([...again]).toEqual(Array(4).fill(COVER.canopy))
  })
})

describe('colorsOf', () => {
  it('is three floats a vertex, in the palette the chart uses', () => {
    const colors = colorsOf(Uint8Array.from([COVER.water, COVER.ground]))
    expect(colors).toHaveLength(6)
    // Float32, so compared as such rather than against the doubles the palette is written in.
    for (const [i, want] of [...COVER_RGB[COVER.water], ...COVER_RGB[COVER.ground]].entries()) {
      expect(colors[i]).toBeCloseTo(want, 5)
    }
  })
})

/**
 * Two surfaces, not one. A wood is a thing you can see the shape of the hill through, so the
 * vegetation is its own translucent sheet and the solid ground beneath it stays solid ground.
 */
describe('the two mesh layers', () => {
  /** Flat earth at 50, with 10 m of trees over the eastern half. */
  const wooded = samplePatch(centre, 10, 4, flat({
    ground: () => 50,
    surface: (e) => (e >= centre.e ? 60 : 50),
  }))

  it('puts the solid ground on the earth, not on the treetops', () => {
    const solid = meshOf(wooded, 0)
    const ys = [...solid.positions].filter((_, i) => i % 3 === 1)
    expect(new Set(ys)).toEqual(new Set([50]))
  })

  it('puts the canopy sheet on the treetops, and closes its edges down to the earth', () => {
    const canopy = meshOf(wooded, 0, 'canopy')
    const used = new Set([...canopy.indices].map((v) => canopy.positions[v * 3 + 1]))
    expect(used).toEqual(new Set([60, 50]))
  })

  it('draws no canopy where nothing is standing', () => {
    expect(meshOf(samplePatch(centre, 10, 3, flat()), 0, 'canopy').indices).toHaveLength(0)
  })

  it('keeps a building solid, or leaves it to its own mesh and draws the earth under it', () => {
    const built = samplePatch(centre, 10, 2, flat({
      ground: () => 50, surface: () => 62, building: () => true,
    }))
    const heights = (layer: 'solid' | 'earth') => {
      const mesh = meshOf(built, 0, layer)
      const sheet = [...mesh.indices].filter((v) => mesh.colors[v * 3] !== Math.fround(CUT_RGB[0]))
      return new Set(sheet.map((v) => mesh.positions[v * 3 + 1]))
    }
    expect(heights('solid')).toEqual(new Set([62]))
    expect(heights('earth')).toEqual(new Set([50]))
    expect(meshOf(built, 0, 'canopy').indices).toHaveLength(0)
  })

  it('closes a building the edge of the model cuts through, with walls facing out', () => {
    const built = samplePatch(centre, 10, 2, flat({
      ground: () => 50, surface: () => 62, building: () => true,
    }))
    const { positions: p, colors, indices } = meshOf(built, 0)
    const vec = (v: number) => [p[v * 3]!, p[v * 3 + 1]!, p[v * 3 + 2]!]
    let walls = 0
    for (let t = 0; t < indices.length; t += 3) {
      const [a, b, c] = [indices[t]!, indices[t + 1]!, indices[t + 2]!].map(vec) as number[][]
      if (colors[indices[t]! * 3] !== Math.fround(CUT_RGB[0])) continue
      walls++
      // The face normal, (b - a) x (c - a), against the direction from the centre to the wall.
      const [ux, uy, uz] = [b![0]! - a![0]!, b![1]! - a![1]!, b![2]! - a![2]!]
      const [vx, vy, vz] = [c![0]! - a![0]!, c![1]! - a![1]!, c![2]! - a![2]!]
      const normal = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx]
      const mid = [(a![0]! + b![0]! + c![0]!) / 3, (a![2]! + b![2]! + c![2]!) / 3]
      expect(normal[0]! * mid[0]! + normal[2]! * mid[1]!).toBeGreaterThan(0)
      expect(Math.min(a![1]!, b![1]!, c![1]!)).toBe(50)
    }
    // Four sides of one cell, two triangles each.
    expect(walls).toBe(8)
  })

  /**
   * The wall drops straight down from the sheet. A quad sloping from the treetops to the field
   * beside them would reach the ground at a point the sheet does not stand over, which is the older
   * bug this also still guards.
   */
  it('drops every wall vertex straight down from one on the sheet', () => {
    const canopy = meshOf(wooded, 0, 'canopy')
    const where = (v: number) => `${canopy.positions[v * 3]},${canopy.positions[v * 3 + 2]}`
    const used = [...new Set(canopy.indices)]
    const tops = new Set(used.filter((v) => canopy.positions[v * 3 + 1] === 60).map(where))
    const feet = used.filter((v) => canopy.positions[v * 3 + 1] === 50)
    expect(feet).not.toHaveLength(0)
    expect(feet.every((v) => tops.has(where(v)))).toBe(true)
  })
})

/**
 * Which end of a line the size references stand at. Smaller relief is flatter, and the answer has
 * to be "nowhere" rather than "here" over ground the survey has not covered.
 */
describe('groundAround', () => {
  /** A step: level at 50 to the west of the middle, and a ramp climbing away to the east. */
  const stepped = samplePatch(centre, 60, 121, flat({
    ground: (e) => (e < centre.e ? 50 : 50 + (e - centre.e) * 0.5),
    surface: (e) => (e < centre.e ? 50 : 50 + (e - centre.e) * 0.5),
  }))

  it('reads the level side as flat and the ramp as not', () => {
    const west = groundAround(stepped, -30, 0, 6)
    const east = groundAround(stepped, 30, 0, 6)
    expect(west.relief).toBeCloseTo(0, 5)
    expect(west.top).toBeCloseTo(50, 5)
    expect(east.relief).toBeGreaterThan(5)
    // The highest of the circle, not its middle: something standing here stands on that.
    expect(east.top).toBeGreaterThan(65)
  })

  it('says nothing where the survey has not covered enough of the circle', () => {
    const holed = samplePatch(centre, 60, 121, flat({
      ground: (e) => (e < centre.e ? NaN : 50),
      surface: () => 50,
    }))
    expect(groundAround(holed, -30, 0, 6).relief).toBeNaN()
    expect(groundAround(holed, 30, 0, 6).relief).toBeCloseTo(0, 5)
  })

  it('says nothing outside the patch, rather than reporting the edge as level', () => {
    expect(groundAround(stepped, -400, 0, 6).relief).toBeNaN()
  })

  it('stands on the roof where there is a building, since a roof is a floor', () => {
    const town = samplePatch(centre, 60, 121, flat({
      ground: () => 50,
      surface: (e) => (e < centre.e ? 62 : 50),
      building: (e) => e < centre.e,
    }))
    const roof = groundAround(town, -30, 0, 6)
    expect(roof.building).toBeCloseTo(1, 2)
    // The drawn height, not the street underneath it -- anything placed at 50 would be inside it.
    expect(roof.top).toBeCloseTo(62, 5)
    expect(groundAround(town, 30, 0, 6).building).toBeCloseTo(0, 2)
  })

  /**
   * The rough patch of a 300 m line has cells eight metres across, so a radius of five sampled
   * exactly one of them and called every spot in the county perfectly flat.
   */
  it('widens its circle to the cell size, rather than reading a single cell', () => {
    const coarse = samplePatch(centre, 400, 101, flat({
      ground: (e) => (e < centre.e ? 50 : 90),
      surface: (e) => (e < centre.e ? 50 : 90),
    }))
    expect(coarse.step).toBeGreaterThan(6)
    expect(groundAround(coarse, 0, 0, 5).relief).toBeGreaterThan(30)
  })

  it('reports how much of the circle has trees over it', () => {
    const wood = samplePatch(centre, 60, 121, flat({
      ground: () => 50,
      surface: (e) => (e < centre.e ? 68 : 50),
    }))
    expect(groundAround(wood, -30, 0, 6).canopy).toBeCloseTo(1, 2)
    expect(groundAround(wood, 30, 0, 6).canopy).toBeCloseTo(0, 2)
  })
})

/**
 * How high to stand something, as opposed to how good a spot is. The two take different circles:
 * judging wants a wide one so the spread means something, standing wants only what is covered --
 * the maximum over a wide circle floats a van above any slope it is parked on.
 */
describe('standingHeight', () => {
  const ramp = samplePatch(centre, 60, 121, flat({
    ground: (e) => 50 + (e - centre.e) * 0.4,
    surface: (e) => 50 + (e - centre.e) * 0.4,
  }))

  it('takes the highest of what the footprint covers, and no more', () => {
    // A 4 m reach on a 0.4 slope is 1.6 m of rise, so the top is 1.6 above the middle -- not the
    // 4.8 that the 12 m circle groundAround widens to would have given.
    expect(standingHeight(ramp, 0, 0, 4) - 50).toBeCloseTo(1.6, 1)
    expect(standingHeight(ramp, 0, 0, 12) - 50).toBeCloseTo(4.8, 1)
  })

  it('reads the cell it is on where the footprint is smaller than one', () => {
    const coarse = samplePatch(centre, 400, 101, flat({ ground: () => 50, surface: () => 50 }))
    expect(coarse.step).toBeGreaterThan(4)
    expect(standingHeight(coarse, 0, 0, 4)).toBeCloseTo(50, 5)
  })

  it('stands on the roof rather than the street under it', () => {
    const town = samplePatch(centre, 60, 121, flat({
      ground: () => 50, surface: () => 61, building: () => true,
    }))
    expect(standingHeight(town, 0, 0, 4)).toBeCloseTo(61, 5)
  })
})

describe('drape', () => {
  // 5 vertices a side, 1 m apart, x from -2 to 2; a 10 m building from x = 1 east.
  const patch = samplePatch(centre, 2, 5, flat({
    building: (e) => e >= centre.e + 1,
    surface: (e) => (e >= centre.e + 1 ? 60 : 50),
  }))

  /** Heights at `x` along a drape of the x axis from -2 to 2, both of them at a step. */
  const heightsAt = (segs: Seg[], x: number) => {
    const d = polyline(segs, (t, y) => [t * 4 - 2, y, 0])
    return [...d].filter((_, i) => i % 3 === 1 && Math.abs(d[i - 1]! - x) < 1e-9)
  }

  it('lies on the triangles as drawn, the wall across its cell included', () => {
    const d = drape(patch, 'solid', -2, 0.5, 2, 0.5)
    expect(heightsAt(d, -1)).toEqual([50])
    expect(heightsAt(d, 0.5)).toEqual([55])
    expect(heightsAt(d, 2)).toEqual([60])
  })

  it('lies on the canopy sheet where it is drawn, and on the ground beyond it', () => {
    const wood = samplePatch(centre, 2, 5, flat({ surface: (e) => (e <= centre.e ? 70 : 50) }))
    const d = overlay(drape(wood, 'solid', -2, 0, 2, 0), drape(wood, 'canopy', -2, 0, 2, 0))
    expect(heightsAt(d, -1)).toEqual([70])
    expect(heightsAt(d, 0)).toEqual([70, 50])
    expect(heightsAt(d, 2)).toEqual([50])
  })
})

/** Face up, covering the square once, with every edge inside it shared by exactly two triangles. */
const expectOneSheet = (p: Float32Array, indices: Uint32Array, half: number) => {
  const uses = new Map<string, number>()
  let area = 0
  for (let t = 0; t < indices.length; t += 3) {
    const tri = [indices[t]!, indices[t + 1]!, indices[t + 2]!]
    const [a, b, c] = tri.map((v) => [p[v * 3]!, p[v * 3 + 2]!])
    area += ((b![1]! - a![1]!) * (c![0]! - a![0]!) - (b![0]! - a![0]!) * (c![1]! - a![1]!)) / 2
    tri.forEach((v, i) => {
      const key = [v, tri[(i + 1) % 3]!].sort((x, y) => x - y).join()
      uses.set(key, (uses.get(key) ?? 0) + 1)
    })
  }
  expect(area).toBeCloseTo(4 * half * half, 6)
  for (const [key, n] of uses) {
    const [u, v] = key.split(',').map(Number)
    const rim = [u!, v!].every((k) => Math.abs(p[k * 3]!) === half) || [u!, v!].every((k) => Math.abs(p[k * 3 + 2]!) === half)
    expect(n).toBe(rim ? 1 : 2)
  }
}

describe('withFineGround', () => {
  it('puts the cells round a point into the ground as one closed sheet, every cell its own height', () => {
    // On a cell centre, two metres a vertex, over ground that steps between neighbouring cells.
    const at = { e: 400_000.5, n: 5_785_000.5 }
    const patch = samplePatch(at, 20, 21, flat({ ground: (e, n) => 50 + (Math.floor(e * 7 + n * 3) % 5) }))
    const cell = (ci: number, cj: number) => 60 + (ci % 3) + (cj % 2)
    const squares = fineSquaresAround(patch, [{ e: at.e - 7, n: at.n + 3 }], 5)
    const { positions: p, indices } = withFineGround(patch, meshOf(patch, 0, 'earth'), squares, cell, () => COVER.ground, 0)

    expectOneSheet(p, indices, 20)
    const [west, south, east, north] = extentOf(patch, squares[0]!)
    let inside = 0
    for (let k = 0; k < p.length / 3; k++) {
      const [e, n] = [at.e + p[k * 3]!, at.n - p[k * 3 + 2]!]
      if (e < west || e > east || n < south || n > north || !indices.includes(k)) continue
      inside++
      expect(p[k * 3 + 1]).toBe(cell(Math.floor(e), Math.floor(n)))
    }
    expect(inside).toBe((east - west + 1) * (north - south + 1))
  })

  it('closes the coarse cell left between two squares one cell apart', () => {
    const at = { e: 400_000.5, n: 5_785_000.5 }
    const patch = samplePatch(at, 20, 21, flat())
    const squares = [{ c0: 4, r0: 4, c1: 6, r1: 6 }, { c0: 7, r0: 4, c1: 9, r1: 6 }]
    const { positions, indices } = withFineGround(patch, meshOf(patch, 0, 'earth'), squares, () => 60, () => COVER.ground, 0)
    expectOneSheet(positions, indices, 20)
  })
})
