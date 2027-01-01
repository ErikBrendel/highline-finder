/**
 * Finding a place by name, through Photon: OpenStreetMap's names, no key, open CORS.
 *
 * It is komoot's server, free to use as long as the use is fair, so callers wait for a pause in the
 * typing instead of asking on every letter.
 */

import { DEV_MODE } from './devMode.js'
import { t } from './i18n.js'

type Bbox = [south: number, west: number, north: number, east: number]

export interface Place {
  name: string
  /** What tells it from its namesakes: the town, the district, the state. */
  detail: string
  bbox: Bbox
}

export interface PhotonFeature {
  properties: {
    name?: string
    countrycode?: string
    city?: string
    county?: string
    state?: string
    /** West, north, east, south. Missing for anything mapped as a point. */
    extent?: [number, number, number, number]
  }
  geometry: { coordinates: [number, number] }
}

/** Where places are looked for, and the country codes that are kept of what is found. */
const SEARCHED = DEV_MODE
  ? { bbox: '-6.5,41.2,31.5,71.3', countries: ['DE', 'FR', 'CH', 'LI', 'AT', 'GB', 'NO'] }
  : { bbox: '5.8,47.2,15.1,55.1', countries: ['DE'] }
const SHOWN = 6

/** Half the least height of a view, in degrees: a crag is a point, and its surroundings are the question. */
const ROOM_LAT = 0.0025
const ROOM_LON = 0.004

const around = (lat: number, lon: number): Bbox => [lat - ROOM_LAT, lon - ROOM_LON, lat + ROOM_LAT, lon + ROOM_LON]

/** A pasted "51.7365, 11.018", the way Google Maps copies it. */
export function parseCoordinates(text: string): Place | null {
  const m = /^\s*(-?\d{1,2}\.\d+)\s*[,;\s]\s*(-?\d{1,3}\.\d+)\s*$/.exec(text)
  if (!m) return null
  const [lat, lon] = [Number(m[1]), Number(m[2])]
  if (Math.abs(lat) > 85 || Math.abs(lon) > 180) return null
  return { name: `${lat}, ${lon}`, detail: t('Coordinates', 'Koordinaten'), bbox: around(lat, lon) }
}

export function toPlaces(features: PhotonFeature[]): Place[] {
  const places = new Map<string, Place>()
  for (const { properties: p, geometry } of features) {
    // The box asked for takes in some of the neighbours, where nothing here can measure a line.
    if (!p.name || !SEARCHED.countries.includes(p.countrycode ?? '')) continue
    const [lon, lat] = geometry.coordinates
    const [south, west, north, east] = around(lat, lon)
    const [w, n, e, s] = p.extent ?? [west, north, east, south]
    const detail = [...new Set([p.city, p.county, p.state])].filter((x) => x && x !== p.name).join(', ')
    // One hotel is often mapped twice, as the building and as the business in it.
    const key = `${p.name}|${detail}`
    if (places.has(key)) continue
    places.set(key, {
      name: p.name,
      detail,
      bbox: [Math.min(s, south), Math.min(w, west), Math.max(n, north), Math.max(e, east)],
    })
  }
  return [...places.values()].slice(0, SHOWN)
}

export async function searchPlaces(text: string, signal: AbortSignal): Promise<Place[]> {
  const coordinates = parseCoordinates(text)
  if (coordinates) return [coordinates]
  const query = new URLSearchParams({ q: text.trim(), lang: 'de', limit: '15', bbox: SEARCHED.bbox })
  const res = await fetch(`https://photon.komoot.io/api/?${query}`, { signal })
  if (!res.ok) throw new Error(`Photon answered ${res.status}`)
  return toPlaces((await res.json()).features)
}
