import { describe, expect, it } from 'vitest'
import { Grid } from './grid.js'
import { rasteriseFaces } from './lod1.js'
import { BuildingBlock, decodeBuildings, isBuilding, taggedHeight, withCourtyards } from './osmBuildings.js'

describe('building blocks', () => {
  it('returns outlines and heights as they went in, west of zone 33 as well', () => {
    const key = '-16-1414'
    const buildings = [
      { ring: [-63990, 5656010, -63980.5, 5656010, -63980.5, 5656020.3], height: 12.5 },
      { ring: [-63000, 5657000, -62990, 5657000, -62990, 5657010], height: null },
    ]
    const block = new BuildingBlock(key)
    buildings.forEach((b) => block.add(b))
    expect(decodeBuildings(key, block.pack())).toEqual(buildings)
  })

  it('leaves a courtyard open', () => {
    const square = (from: number, to: number) => [from, from, to, from, to, to, from, to, from, from]
    const roof = Grid.filled(10, 10, 0, 10, 1)
    rasteriseFaces([{ ring: withCourtyards(square(0, 10), [square(3, 7)]), z: 5 }], roof)
    expect(roof.nearest(1.5, 5.5)).toBe(5)
    expect(roof.nearest(5.5, 5.5)).toBeNaN()
  })
})

describe('building tags', () => {
  it('takes the height, else the storeys and a roof on top', () => {
    expect(taggedHeight({ height: '12.5 m', 'building:levels': '2' })).toBe(12.5)
    expect(taggedHeight({ 'building:levels': '4' })).toBe(15)
    expect(taggedHeight({ 'building:levels': '4', 'roof:levels': '0' })).toBe(12)
    expect(taggedHeight({ height: 'tall' })).toBeNull()
  })

  it('leaves out what does not stand', () => {
    expect(isBuilding({ building: 'yes' })).toBe(true)
    expect(isBuilding({ building: 'no' })).toBe(false)
    expect(isBuilding({ building: 'garage', location: 'underground' })).toBe(false)
  })
})
