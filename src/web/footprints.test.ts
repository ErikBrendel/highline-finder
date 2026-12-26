import { describe, expect, it } from 'vitest'
import { Grid } from '../shared/grid.js'
import { ASSUMED_HEIGHT, rasteriseFootprints } from './footprints.js'

const strip = (from: number, to: number) => [from, 0, to, 0, to, 10, from, 10]

describe('rasteriseFootprints', () => {
  it('stands buildings on the ground, says which heights are guessed, and leaves a roof already there', () => {
    const ground = Grid.filled(10, 10, 0, 10, 1)
    ground.data.fill(100)
    const roof = Grid.filled(10, 10, 0, 10, 1)
    roof.data[9] = 104
    const assumed = Grid.filled(10, 10, 0, 10, 1)
    const buildings = [
      { ring: strip(0, 3), height: 6 },
      { ring: strip(5, 10), height: null },
    ]
    rasteriseFootprints(buildings, ground, roof, assumed)

    const at = [1, 4, 6, 9]
    expect(at.map((col) => roof.data[col])).toEqual([106, NaN, 100 + ASSUMED_HEIGHT, 104])
    expect(at.map((col) => assumed.data[col])).toEqual([NaN, NaN, 1, NaN])
  })
})
