import { describe, expect, it } from 'vitest'
import {
  ensureTerrain, fetchingWindows, onWindowActivity, standingGround, surfaceBelowTerrain, windowsFor,
} from './terrain.js'
import { Grid } from '../shared/grid.js'

const TILE = 256
/**
 * The window a point is actually read from.
 *
 * A window is named by its south-west corner but its grid is indexed from the north-west one, so a
 * northing exactly on a seam belongs to the window below. Flooring both -- which is what this
 * helper and the code it checks both used to do -- disagrees with the reader at every multiple of
 * the window size, and the reader answers NaN there.
 */
const windowOf = (e: number, n: number) => `${Math.floor(e / TILE)}_${Math.ceil(n / TILE) - 1}`

describe('fetchingWindows', () => {
  it('is already true when a fetch is announced, and false once the last window has failed', async () => {
    const seen: [string, boolean][] = []
    const off = onWindowActivity((e) => seen.push([e.state, fetchingWindows()]))
    // Far outside Germany, so no source covers it and nothing is requested.
    const nowhere = { e: 400_100, n: 100 }
    await expect(ensureTerrain(nowhere, nowhere, 1)).rejects.toThrow('no elevation source')
    off()
    expect(seen).toEqual([['loading', true], ['failed', false]])
  })
})

describe('windowsFor', () => {
  it('covers every point along the line', () => {
    const a = { e: 400_000, n: 5_785_000 }
    const b = { e: 402_700, n: 5_787_900 }
    const keys = new Set(windowsFor(a, b).map(([tx, ty]) => `${tx}_${ty}`))
    for (let i = 0; i <= 400; i++) {
      const t = i / 400
      expect(keys).toContain(windowOf(a.e + (b.e - a.e) * t, a.n + (b.n - a.n) * t))
    }
  })

  it('asks for a band along a diagonal rather than its bounding box', () => {
    const a = { e: 400_000, n: 5_785_000 }
    const b = { e: 402_800, n: 5_787_800 }
    const side = Math.ceil(2800 / TILE) + 3
    expect(windowsFor(a, b).length).toBeLessThan((side * side) / 2)
  })

  it('covers a single point and its neighbours, for dragging', () => {
    const a = { e: 400_100, n: 5_785_100 }
    expect(windowsFor(a, a)).toHaveLength(9)
  })

  it('spends the margin in metres rather than rounding it up to whole windows', () => {
    const a = { e: 400_100, n: 5_785_100 }
    const b = { e: 400_600, n: 5_785_400 }
    // A 20 m band round a 580 m line touches four windows here. Rounded up to a window it was a
    // ring of neighbours round every step, which is what made the overlay light up ground the line
    // comes nowhere near.
    expect(windowsFor(a, b, 20).length).toBeLessThan(windowsFor(a, b).length / 2)
    // Monotone in the margin, with no step at a window boundary: asking for less never costs more.
    const sizes = [1, 20, 60, 150, 256].map((m) => windowsFor(a, b, m).length)
    expect(sizes).toEqual([...sizes].sort((x, y) => x - y))
  })

  it('still covers the whole band it was asked for, not just the centreline', () => {
    const a = { e: 400_100, n: 5_785_100 }
    const b = { e: 402_700, n: 5_786_400 }
    const margin = 30
    const keys = new Set(windowsFor(a, b, margin).map(([tx, ty]) => `${tx}_${ty}`))
    const len = Math.hypot(b.e - a.e, b.n - a.n)
    const [dx, dy] = [(b.e - a.e) / len, (b.n - a.n) / len]
    for (let i = 0; i <= 2000; i++) {
      const t = i / 2000
      const [e, n] = [a.e + (b.e - a.e) * t, a.n + (b.n - a.n) * t]
      for (const off of [-margin, 0, margin]) {
        expect(keys).toContain(windowOf(e - dy * off, n + dx * off))
      }
    }
  })

  it('reads a northing on a seam from the window below it, the one holding that row', () => {
    const seam = 22_598 * TILE
    const at = { e: 400_000, n: seam }
    expect(windowsFor(at, at, 0)).toEqual([[Math.floor(400_000 / TILE), 22_597]])
  })

  it('covers a corridor running along a seam', () => {
    const seam = 22_598 * TILE
    const a = { e: 400_000, n: seam }
    const b = { e: 400_600, n: seam }
    const keys = new Set(windowsFor(a, b, 1).map(([tx, ty]) => `${tx}_${ty}`))
    for (let e = a.e; e <= b.e; e += 10) expect(keys).toContain(windowOf(e, seam))
  })
})

describe('standingGround', () => {
  /** Four metres of flat terrain, a building over the right half modelled at 9 m and measured at 7. */
  const make = (fill: (col: number) => number) => {
    const g = Grid.filled(4, 1, 1000, 5_000_001, 1)
    for (let col = 0; col < 4; col++) g.data[col] = fill(col)
    return g
  }
  const win = {
    ground: make(() => 4),
    surface: make((col) => (col >= 2 ? 7 : 4)),
    roof: make((col) => (col >= 2 ? 9 : NaN)),
  }

  it('stands on the measured roof where there is a building and on the terrain where there is not', () => {
    expect(standingGround(win, 1000.5, 5_000_000.5)).toBe(4)
    expect(standingGround(win, 1002.5, 5_000_000.5)).toBe(7)
  })

  it('falls back to the modelled roof where no surface model has arrived', () => {
    expect(standingGround({ ...win, surface: make(() => NaN) }, 1002.5, 5_000_000.5)).toBe(9)
  })

  it('never reads a roof below the terrain beside it', () => {
    expect(standingGround({ ...win, ground: make(() => 11) }, 1002.5, 5_000_000.5)).toBe(11)
  })
})

describe('surfaceBelowTerrain', () => {
  /** A 30 m cliff at e = 0, high to the east. */
  const cliff = (e: number) => (e < 0 ? 100 : 130)

  it('notices ground that was dug away after the terrain was scanned', () => {
    expect(surfaceBelowTerrain(cliff, () => 95, -20, 0)).toBe(true)
  })

  it('takes a cliff edge the two surveys place two metres apart for the same cliff', () => {
    expect(surfaceBelowTerrain(cliff, (e) => cliff(e - 2), 1, 0)).toBe(false)
  })

  it('says nothing about trees or where either is unknown', () => {
    expect(surfaceBelowTerrain(cliff, () => 120, -20, 0)).toBe(false)
    expect(surfaceBelowTerrain(cliff, () => NaN, -20, 0)).toBe(false)
  })
})
