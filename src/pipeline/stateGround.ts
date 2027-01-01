import { readFileSync } from 'node:fs'
import { toWgs84, utmBounds } from '../shared/geo.js'
import { nearState, stateBox } from '../web/coverage.js'
import { CHUNK_M, chunkBounds, chunkName, chunksOver } from './chunks.js'

const BOUNDARIES = new URL('../web/public/boundaries.json', import.meta.url).pathname
const COUNTRIES = new URL('countries.json', import.meta.url).pathname

interface Boundaries {
  features: { properties: { name: string }; geometry: { coordinates: [number, number][][] } }[]
}

const rings = new Map<string, number[][][]>(
  (JSON.parse(readFileSync(BOUNDARIES, 'utf8')) as Boundaries).features.map((f) => [
    f.properties.name,
    f.geometry.coordinates,
  ]),
)

export const STATE_NAMES = [...rings.keys()]
const abroad = JSON.parse(readFileSync(COUNTRIES, 'utf8')) as { name: string; rings: number[][][] }[]
export const COUNTRY_NAMES = abroad.map((c) => c.name)
for (const country of abroad) rings.set(country.name, country.rings)
const boxes = new Map([...rings.keys()].map((name) => [name, stateBox(name)]))

function covers(name: string, { lat, lon }: ReturnType<typeof toWgs84>): boolean {
  const [west, south, east, north] = boxes.get(name)!
  if (lat < south || lat > north || lon < west || lon > east) return false
  let inside = false
  for (const ring of rings.get(name)!) {
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [xi, yi] = ring[i] as [number, number]
      const [xj, yj] = ring[j] as [number, number]
      if (yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside
    }
  }
  return inside
}

/** Whether a point in EPSG:25833 is on a state's or country's ground, to the 100 m or so its outline is good for. */
export const inState = (name: string, e: number, n: number): boolean => covers(name, toWgs84(e, n))

export function inAnyState(e: number, n: number): boolean {
  const at = toWgs84(e, n)
  return STATE_NAMES.some((name) => covers(name, at))
}

const SAMPLES = 24
/** Metres from a chunk's middle that its corners and the error of a coarse outline stay within. */
const NEAR = 10_000

/** Every chunk holding some of a state's or country's ground, sampled on a 24 x 24 grid. */
export function chunksOfState(name: string): string[] {
  if (!rings.has(name)) throw new Error(`no state named ${name}, only ${[...rings.keys()].join(', ')}`)
  const [west, south, east, north] = stateBox(name)
  const step = CHUNK_M / SAMPLES
  const offsets = Array.from({ length: SAMPLES }, (_, i) => (i + 0.5) * step)
  return chunksOver(utmBounds({ west, south, east, north }))
    .filter((c) => {
      const { minE, minN } = chunkBounds(c)
      const { lat, lon } = toWgs84(minE + CHUNK_M / 2, minN + CHUNK_M / 2)
      if (!nearState(name, lon, lat, NEAR)) return false
      return offsets.some((de) => offsets.some((dn) => inState(name, minE + de, minN + dn)))
    })
    .map(chunkName)
}
