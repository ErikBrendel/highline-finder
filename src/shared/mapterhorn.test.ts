import { describe, expect, it } from 'vitest'
import { MERCATOR_HALF, toMercator } from './geo.js'
import { Grid } from './grid.js'
import { TERRAIN_ZOOM, decodeTerrarium, fillTerrain, type TileHeights } from './mapterhorn.js'

describe('decodeTerrarium', () => {
  it('reads heights with and without an alpha channel', () => {
    expect([...decodeTerrarium(new Uint8Array([128, 100, 128, 127, 255, 0]), 3)]).toEqual([100.5, -1])
    expect([...decodeTerrarium(new Uint8Array([128, 100, 128, 255]), 4)]).toEqual([100.5])
  })
})

describe('fillTerrain', () => {
  const [e0, n1] = [400_000, 5_800_000]
  const perMetre = (512 * 2 ** TERRAIN_ZOOM) / (2 * MERCATOR_HALF)
  const pixelOf = (e: number, n: number) => {
    const [x, y] = toMercator(e, n)
    return [(x + MERCATOR_HALF) * perMetre - 0.5, (MERCATOR_HALF - y) * perMetre - 0.5] as const
  }
  const [px0, py0] = pixelOf(e0, n1).map(Math.floor) as [number, number]
  /** A slope whose height says which pixel it was read from. */
  const slope: TileHeights = async (_z, x, y) =>
    Float32Array.from({ length: 512 * 512 }, (_, i) =>
      (x * 512 + (i % 512) - px0) + 2 * (y * 512 + Math.floor(i / 512) - py0))

  it('puts every pixel where it lies on the ground, across tile borders', async () => {
    const grid = Grid.filled(700, 700, e0, n1, 1)
    await fillTerrain(grid, 0, 0, 700, TERRAIN_ZOOM, slope)
    for (const [col, row] of [[0, 0], [699, 0], [0, 699], [350, 420], [699, 699]] as const) {
      const [px, py] = pixelOf(e0 + col + 0.5, n1 - row - 0.5)
      expect(grid.data[row * 700 + col]).toBeCloseTo(px - px0 + 2 * (py - py0), 1)
    }
  })

  it('leaves ground without a tile unknown', async () => {
    const grid = Grid.filled(20, 20, e0, n1, 1)
    await fillTerrain(grid, 0, 0, 20, TERRAIN_ZOOM, async () => null)
    expect(grid.data.every(Number.isNaN)).toBe(true)
  })
})
