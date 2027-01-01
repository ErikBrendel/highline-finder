import { writeFile } from 'node:fs/promises'

/**
 * Everything outside Germany, for the map to darken: the world with the country cut out.
 *
 * Run by hand and about never: `npm run uncovered`. The output is committed.
 *
 * From OpenStreetMap rather than from VG250 like the state borders, because its outline runs out to
 * sea. Cut along the coast, the map would be dark between the islands.
 */

const OUT = new URL('../web/public/uncovered.json', import.meta.url)

const GERMANY = 'R51477'
/** Degrees, about 100 m. */
const TOLERANCE = 0.001

const LOOKUP =
  `https://nominatim.openstreetmap.org/lookup?osm_ids=${GERMANY}` +
  `&format=geojson&polygon_geojson=1&polygon_threshold=${TOLERANCE}`

/** As far north and south as a web map goes. */
const WORLD = [[-180, -85], [180, -85], [180, 85], [-180, 85], [-180, -85]]

async function main() {
  const res = await fetch(LOOKUP, { headers: { 'User-Agent': 'outline-tool/1.0' } })
  if (!res.ok) throw new Error(`Nominatim failed: HTTP ${res.status}`)
  const { features } = (await res.json()) as GeoJSON.FeatureCollection<GeoJSON.Polygon | GeoJSON.MultiPolygon>
  const holes = features
    .flatMap(({ geometry }) => (geometry.type === 'MultiPolygon' ? geometry.coordinates : [geometry.coordinates]))
    .map(([outer]) => outer!.map((point) => point.map((v) => Math.round(v * 1e4) / 1e4)))
  const text = JSON.stringify({ type: 'Polygon', coordinates: [WORLD, ...holes] })
  await writeFile(OUT, `${text}\n`)
  console.log(`wrote uncovered.json: ${holes.length} holes, ${(text.length / 1024).toFixed(0)} KB`)
}

main().catch((e: unknown) => {
  console.error(e)
  process.exit(1)
})
