import { describe, expect, it } from 'vitest'
import { Grid } from '../shared/grid.js'
import { putPoints } from './sources.js'

describe('putPoints', () => {
  it('puts each height into its square metre, with or without the zone before the easting', () => {
    const grid = Grid.filled(2, 2, 477000, 5924002, 1)
    const text = 'x y z\n477000 5924000 1.25\n32477001.00 5924001.00 -0.50\r\n477000 5924002 9\n'
    putPoints(new TextEncoder().encode(text), grid)
    expect([...grid.data]).toEqual([NaN, -0.5, 1.25, NaN])
  })
})
