import { createWriteStream } from 'node:fs'
import { mkdir, rename, rm, stat } from 'node:fs/promises'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { join } from 'node:path'
import { persistently } from '../pipeline/persistently.js'

/**
 * The OpenStreetMap extract for one German state or a country, downloaded once and kept.
 *
 * Shared by the two tools that read one: `npm run osm`, which builds the roads and water the app
 * ships with, and `npm run boundaries`, which traces the borders it draws. Both are run by
 * hand and rarely, and both would otherwise carry their own copy of this.
 *
 * Cached by presence rather than by age. An extract is a few hundred megabytes and a state border
 * moves about never; deleting the file is how you ask for a fresh one.
 */

const CACHE = new URL('../../data/cache/', import.meta.url).pathname
const COUNTRIES = ['germany', 'france', 'switzerland', 'liechtenstein', 'austria', 'norway', 'poland', 'slovakia', 'slovenia']
const NAMED_OTHERWISE: Record<string, string> = {
  czechia: 'czech-republic',
  england: 'united-kingdom/england',
  wales: 'united-kingdom/wales',
}
const geofabrik = (area: string) => {
  const path = NAMED_OTHERWISE[area] ?? (COUNTRIES.includes(area) ? area : `germany/${area}`)
  return `https://download.geofabrik.de/europe/${path}-latest.osm.pbf`
}

export function extractPath(state: string): string {
  return join(CACHE, `${state}-latest.osm.pbf`)
}

export async function ensureExtract(state: string, fresh = false): Promise<string> {
  const path = extractPath(state)
  if (fresh) await rm(path, { force: true })
  try {
    const { size, mtime } = await stat(path)
    console.log(
      `${state}: cached, ${(size / 1048576).toFixed(0)} MB from ${mtime.toISOString().slice(0, 10)}` +
        ' (delete it to refresh)',
    )
    return path
  } catch {
    // Not there yet, which is the only reason to go and get it.
  }
  await mkdir(CACHE, { recursive: true })
  const url = geofabrik(state)
  console.log(`${state}: downloading ${url}`)
  const res = await persistently(() => fetch(url, { headers: { 'User-Agent': 'highline-finder/0.1' } }))
  if (!res.ok || !res.body) throw new Error(`${state}: extract download failed, HTTP ${res.status}`)
  // Into a side file first, so an interrupted download is never mistaken for a cached extract.
  await pipeline(Readable.fromWeb(res.body as never), createWriteStream(`${path}.part`))
  await rename(`${path}.part`, path)
  console.log(`  ${((await stat(path)).size / 1048576).toFixed(0)} MB`)
  return path
}
