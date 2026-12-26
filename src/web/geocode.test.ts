import { describe, expect, it } from 'vitest'
import { parseCoordinates, toPlaces, type PhotonFeature } from './geocode.js'

const feature = (properties: PhotonFeature['properties'], coordinates: [number, number] = [11, 51]): PhotonFeature => ({
  properties: { countrycode: 'DE', ...properties },
  geometry: { coordinates },
})

describe('parseCoordinates', () => {
  it('reads latitude first, as Google Maps copies it, and frames the point', () => {
    const [south, west, north, east] = parseCoordinates(' 51.7365, 11.018 ')!.bbox
    expect((south + north) / 2).toBeCloseTo(51.7365)
    expect((west + east) / 2).toBeCloseTo(11.018)
  })

  it('leaves names, postcodes and impossible positions to the search', () => {
    for (const text of ['Bastei', '06502 Thale', '51', '95.5, 11.2']) expect(parseCoordinates(text)).toBeNull()
  })
})

describe('toPlaces', () => {
  it('keeps the whole of a large place and gives a point some surroundings', () => {
    const [berlin, crag] = toPlaces([
      feature({ name: 'Berlin', extent: [13.09, 52.68, 13.76, 52.34] }, [13.4, 52.5]),
      feature({ name: 'Rosstrappe', city: 'Thale', state: 'Sachsen-Anhalt' }),
    ])
    expect(berlin.bbox).toEqual([52.34, 13.09, 52.68, 13.76])
    expect(crag.detail).toBe('Thale, Sachsen-Anhalt')
    expect(crag.bbox[0]).toBeLessThan(51)
    expect(crag.bbox[3]).toBeGreaterThan(11)
  })

  it('drops what is abroad, nameless or listed twice', () => {
    const places = toPlaces([
      feature({ name: 'Berghotel', city: 'Thale' }),
      feature({ name: 'Berghotel', city: 'Thale' }),
      feature({ name: 'Berlingen', countrycode: 'FR' }),
      feature({ city: 'Thale' }),
    ])
    expect(places.map((p) => p.name)).toEqual(['Berghotel'])
  })
})
