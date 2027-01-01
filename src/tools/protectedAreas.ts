import { mkdir, readdir, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { Position } from 'geojson'
import { toUtm33, toWgs84 } from '../shared/geo.js'
import { inside, protectedFiles, type ProtectedArea } from '../shared/protectedAreas.js'
import { stitch } from './osmGeometry.js'
import { simplify } from './simplify.js'

/**
 * The strictly protected areas of Germany, for the filter, the overlay and the open line.
 *
 * Run it by hand, about once a year: `npm run protected`, then publish the lines again, whose files
 * say which of them lie in such an area. From OpenStreetMap, which has practically every reserve;
 * the federal nature agency's own service turns tools away.
 */

const OUT = new URL('../web/public/protected/', import.meta.url).pathname
const OVERPASS = 'https://overpass-api.de/api/interpreter'
const QUERY = `[out:json][timeout:170][maxsize:1073741824];
area["ISO3166-1"="DE"][admin_level=2]->.de;
(
  wr(area.de)[boundary=protected_area];
  wr(area.de)[boundary=national_park];
  wr(area.de)[leisure=nature_reserve];
);
out geom;`

/** Where a rule may begin or end is not known better than this on the ground. */
const TOLERANCE_M = 20

type Points = { lat: number; lon: number }[]
interface Element {
  type: 'way' | 'relation'
  id: number
  tags: Record<string, string>
  geometry?: Points
  members?: { role: string; geometry?: Points }[]
}

const STRICT: Record<string, string> = {
  1: 'Kernzone', '1a': 'Kernzone', '1b': 'Kernzone', 2: 'Nationalpark', 3: 'Naturdenkmal', 4: 'Naturschutzgebiet',
}

/** What kind of strict protection an area has, or null for none. */
function titleOf({ protect_class: level, protection_title: title, boundary, name = '' }: Record<string, string>): string | null {
  if (level && STRICT[level]) return title ?? STRICT[level]
  if (boundary === 'national_park') return title ?? 'Nationalpark'
  const said = `${title ?? ''} ${name}`
  if (/naturdenkmal/i.test(said)) return 'Naturdenkmal'
  return !level && /naturschutzgebiet|^ ?NSG\b/i.test(said) ? 'Naturschutzgebiet' : null
}

/** Where to read more about an area. Anyone can write these tags, so only what is a web address gets through. */
function sourcesOf({ wikipedia = '', website, 'contact:website': contact, url }: Record<string, string>) {
  const site = [website, contact, url]
    .flatMap((tag) => tag?.split(';') ?? [])
    .map((address) => address.trim())
    .find((address) => /^https?:\/\//.test(address) && URL.canParse(address))
  return { ...(/^[a-z]{2,3}:[^/]/.test(wikipedia) && { wikipedia }), ...(site && { website: site }) }
}

const flat = (points: Points) => points.flatMap(({ lat, lon }) => toUtm33(lat, lon))
const pairs = (pts: number[]) => Array.from({ length: pts.length / 2 }, (_, i) => [pts[2 * i]!, pts[2 * i + 1]!])

const toLonLat = (ring: number[][]): Position[] =>
  ring.map(([e, n]) => {
    const { lat, lon } = toWgs84(e!, n!)
    return [Math.round(lon * 1e5) / 1e5, Math.round(lat * 1e5) / 1e5]
  })

async function main(): Promise<void> {
  console.log('asking Overpass for the outlines')
  const res = await fetch(OVERPASS, {
    method: 'POST',
    headers: { 'User-Agent': 'highline-finder/0.1' },
    body: new URLSearchParams({ data: QUERY }),
  })
  if (!res.ok) throw new Error(`Overpass: HTTP ${res.status}`)
  const { elements, remark } = (await res.json()) as { elements: Element[]; remark?: string }
  if (remark) throw new Error(`Overpass: ${remark}`)

  const files = new Map<string, ProtectedArea[]>()
  const kinds = new Map<string, number>()
  const open: string[] = []
  for (const { type, id, tags, geometry, members = [] } of elements) {
    const title = titleOf(tags)
    if (!title) continue
    const ringsOf = (parts: Points[]) => {
      const { rings, dropped } = stitch(parts.map(flat))
      if (dropped) open.push(`${title} ${tags.name ?? ''} (${type} ${id})`)
      return rings.map((ring) => simplify(pairs(ring), TOLERANCE_M)).filter((ring) => ring.length > 3)
    }
    const drawn = members.filter((m) => m.geometry)
    const outer = ringsOf(geometry ? [geometry] : drawn.filter((m) => m.role !== 'inner').map((m) => m.geometry!))
    if (!outer.length) continue
    const holes = ringsOf(drawn.filter((m) => m.role === 'inner').map((m) => m.geometry!))
    const polygons = outer.map((ring) => [ring])
    for (const hole of holes) polygons.find(([ring]) => inside([ring!], hole[0]!))?.push(hole)

    const area: ProtectedArea = {
      type: 'Feature',
      id: type === 'way' ? id : -id,
      properties: { title, name: tags.name ?? '', ...sourcesOf(tags) },
      geometry: { type: 'MultiPolygon', coordinates: polygons.map((rings) => rings.map(toLonLat)) },
    }
    kinds.set(title, (kinds.get(title) ?? 0) + 1)
    const reached = new Set(outer.flatMap((ring) => {
      const [es, ns] = [ring.map((p) => p[0]!), ring.map((p) => p[1]!)]
      return protectedFiles({ minE: Math.min(...es), minN: Math.min(...ns), maxE: Math.max(...es), maxN: Math.max(...ns) })
    }))
    for (const file of reached) files.set(file, [...(files.get(file) ?? []), area])
  }

  const count = [...kinds.values()].reduce((sum, n) => sum + n, 0)
  if (count < 8000) throw new Error(`only ${count} areas, expected about 10,000`)
  await mkdir(OUT, { recursive: true })
  for (const old of await readdir(OUT)) await rm(join(OUT, old))
  let bytes = 0
  for (const [file, features] of files) {
    const text = JSON.stringify({ type: 'FeatureCollection', features })
    bytes += text.length
    await writeFile(join(OUT, file), `${text}\n`)
  }
  await writeFile(join(OUT, 'index.json'), `${JSON.stringify([...files.keys()].sort())}\n`)
  console.log([...kinds].sort((a, b) => b[1] - a[1]).slice(0, 25).map(([title, n]) => `  ${n} ${title}`).join('\n'))
  console.log(`${count} areas in ${files.size} files, ${(bytes / 1048576).toFixed(1)} MB`)
  if (open.length) console.log(`did not close, in part:\n  ${open.join('\n  ')}`)
}

main().catch((e: unknown) => {
  console.error(e)
  process.exit(1)
})
