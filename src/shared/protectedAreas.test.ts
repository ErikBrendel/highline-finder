import { describe, expect, it } from 'vitest'
import { areasUnder, protectedFilesAt, type ProtectedArea } from './protectedAreas.js'

const square = (from: number, to: number) => [[from, from], [to, from], [to, to], [from, to], [from, from]]

/** From 1 to 4 degrees both ways, with a hole from 2 to 3. */
const area: ProtectedArea = {
  type: 'Feature', id: 1, properties: { title: 'Naturschutzgebiet', name: 'Ring' },
  geometry: { type: 'MultiPolygon', coordinates: [[square(1, 4), square(2, 3)]] },
}
const at = (lon: number, lat: number) => ({ lat, lon })
const hits = (a: ReturnType<typeof at>, b: ReturnType<typeof at>) => areasUnder([area], a, b).length > 0

describe('areasUnder', () => {
  it('finds a line with an anchor inside, and one that only passes over', () => {
    expect(hits(at(1.5, 1.5), at(0, 0.5))).toBe(true)
    expect(hits(at(0, 1.5), at(5, 1.6))).toBe(true)
  })

  it('leaves out a line beside the area or wholly in its hole', () => {
    expect(hits(at(0, 2), at(0.5, 5))).toBe(false)
    expect(hits(at(0, 3.5), at(1.5, 5.2))).toBe(false)
    expect(hits(at(2.2, 2.2), at(2.8, 2.7))).toBe(false)
  })
})

it('asks for both files where a line crosses from one into the next', () => {
  expect(protectedFilesAt({ lat: 52.5, lon: 13.34 }, { lat: 52.5, lon: 13.34 })).toHaveLength(1)
  expect(protectedFilesAt({ lat: 52.5, lon: 13.2 }, { lat: 52.5, lon: 13.4 })).toHaveLength(2)
})
