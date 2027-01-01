import { writeFile } from 'node:fs/promises'
import polygonClipping, { type MultiPolygon, type Ring } from 'polygon-clipping'

/**
 * Everything without data, for the map to darken: the world with the countries cut out.
 *
 * Run by hand and about never: `npm run uncovered`. The output is committed: one file for Germany, one
 * for developer mode with the other countries too, and their outlines, rough for choosing a survey and
 * fine for the search.
 *
 * From OpenStreetMap rather than from VG250 like the state borders, because its outlines run out to
 * sea. Cut along the coast, the map would be dark between the islands.
 */

const GERMANY = 'R51477'
const ABROAD = {
  R1403916: 'France',
  R51701: 'Switzerland',
  R1155955: 'Liechtenstein',
  R16239: 'Austria',
  R58447: 'England',
  R58437: 'Wales',
  R1059668: 'Norway',
  R51684: 'Czechia',
  R49715: 'Poland',
  R14296: 'Slovakia',
  R218657: 'Slovenia',
}

/** As far north and south as a web map goes. */
const WORLD = [[-180, -85], [180, -85], [180, 85], [-180, 85], [-180, -85]]

/** The outer rings of each country, simplified to `tolerance` degrees. */
async function outlines(ids: string[], tolerance: number): Promise<Map<string, Ring[]>> {
  const res = await fetch(
    `https://nominatim.openstreetmap.org/lookup?osm_ids=${ids}&format=geojson&polygon_geojson=1&polygon_threshold=${tolerance}`,
    { headers: { 'User-Agent': 'outline-tool/1.0' } },
  )
  if (!res.ok) throw new Error(`Nominatim failed: HTTP ${res.status}`)
  const { features } = (await res.json()) as GeoJSON.FeatureCollection<GeoJSON.Polygon | GeoJSON.MultiPolygon>
  const scale = 10 / tolerance
  return new Map(
    features.map(({ geometry, properties }) => {
      const polygons = geometry.type === 'MultiPolygon' ? geometry.coordinates : [geometry.coordinates]
      const rings = polygons.map(([outer]) => outer!.map((point) => point.map((v) => Math.round(v * scale) / scale) as Ring[number]))
      return [`R${properties!.osm_id}`, rings]
    }),
  )
}

async function write(path: string, data: unknown) {
  const text = JSON.stringify(data)
  await writeFile(new URL(`../${path}`, import.meta.url), `${text}\n`)
  console.log(`wrote ${path}: ${(text.length / 1024).toFixed(0)} KB`)
}

const darkOutside = (holes: Ring[]) => ({ type: 'Polygon', coordinates: [WORLD, ...holes] })

async function main() {
  const fine = await outlines([GERMANY, ...Object.keys(ABROAD)], 0.001)
  await write('web/public/uncovered.json', darkOutside(fine.get(GERMANY)!))

  // Neighbours share a border that was simplified twice, so they overlap and leave gaps until joined.
  const all: MultiPolygon = [...fine.values()].flat().map((ring) => [ring])
  await write('web/public/uncovered-dev.json', darkOutside(polygonClipping.union(all).map(([outer]) => outer!)))

  const rough = await outlines(Object.keys(ABROAD), 0.01)
  const named = (outlines: Map<string, Ring[]>) => Object.entries(ABROAD).map(([id, name]) => ({ name, rings: outlines.get(id) }))
  await write('web/countries.json', named(rough))
  await write('pipeline/countries.json', named(fine))
}

main().catch((e: unknown) => {
  console.error(e)
  process.exit(1)
})
