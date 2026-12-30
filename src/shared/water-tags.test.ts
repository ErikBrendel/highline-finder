import { describe, expect, it } from 'vitest'
import { waterKind } from './water-tags.js'

describe('waterKind', () => {
  it('leaves out a reservoir nobody can see', () => {
    expect(waterKind({ landuse: 'reservoir' })).toBe('water')
    expect(waterKind({ landuse: 'reservoir', location: 'underground' })).toBeNull()
    expect(waterKind({ natural: 'water', covered: 'yes' })).toBeNull()
  })

  it('tells a river drawn as a line from one drawn as an area', () => {
    expect(waterKind({ type: 'waterway', waterway: 'river' })).toBe('waterway')
    expect(waterKind({ type: 'multipolygon', natural: 'water', water: 'river' })).toBe('water')
  })
})
