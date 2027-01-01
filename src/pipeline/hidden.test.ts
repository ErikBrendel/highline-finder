import { expect, it } from 'vitest'
import { toUtm33 } from '../shared/geo.js'
import type { Candidate } from '../shared/types.js'
import { hiddenBy } from './hidden.js'

const place = { lat: 51, lon: 14, radius: 100 }
const [e, n] = toUtm33(place.lat, place.lon)
const line = (from: number, to: number, north: number) =>
  ({ a: { e: e + from, n: n + north }, b: { e: e + to, n: n + north } }) as Candidate

it('hides a line that comes into a place, also between its ends', () => {
  const hidden = hiddenBy([place])
  expect(hidden(line(-500, 500, 90))).toBe(true)
  expect(hidden(line(-500, 500, 110))).toBe(false)
  expect(hidden(line(110, 500, 0))).toBe(false)
  expect(hidden(line(90, 500, 0))).toBe(true)
})
