import { readFile, readdir } from 'node:fs/promises'
import { join } from 'node:path'
import { mergeChunks } from '../pipeline/bestLines.js'
import { RESULTS_DIR, type ChunkResult } from '../pipeline/chunkResult.js'
import { chunkAt, chunkName } from '../pipeline/chunks.js'
import { inLanes } from '../pipeline/mapterhorn.js'
import { DEFAULT_PARAMS, KEEP_PER_KM2 } from '../pipeline/params.js'
import { shipped } from '../pipeline/shipped.js'

/**
 * Merges the chunks in data/nationwide/ and publishes the lines to R2, for the proxy to serve
 * under /lines/.
 *
 * One file per 8 km square under a new version, then the index naming it, for the same reason as in
 * osmUpload.ts. Runs in GitHub Actions, so it talks to Cloudflare's own API with the deploy token.
 */

const BUCKET =
  'https://api.cloudflare.com/client/v4/accounts/053ba900a5229724c70287fff3635098/r2/buckets/highline-finder-osm/objects'

async function put(key: string, value: unknown, cacheControl: string): Promise<void> {
  const res = await fetch(`${BUCKET}/${key}`, {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${process.env.CLOUDFLARE_API_TOKEN}`,
      'Content-Type': 'application/json',
      'Cache-Control': cacheControl,
    },
    body: JSON.stringify(value),
  })
  if (!res.ok) throw new Error(`${key}: HTTP ${res.status} ${await res.text()}`)
}

async function main(): Promise<void> {
  const files = (await readdir(RESULTS_DIR)).filter((f) => /^\d+_\d+\.json$/.test(f))
  const results = await Promise.all(
    files.map(async (f) => JSON.parse(await readFile(join(RESULTS_DIR, f), 'utf8')) as ChunkResult),
  )
  const lines = mergeChunks(results, DEFAULT_PARAMS.dedupRadius, KEEP_PER_KM2)

  const squares = new Map<string, ReturnType<typeof shipped>[]>()
  for (const line of lines) {
    const key = chunkName(chunkAt((line.a.e + line.b.e) / 2, (line.a.n + line.b.n) / 2))
    squares.set(key, [...(squares.get(key) ?? []), shipped(line)])
  }

  const version = new Date().toISOString().replace(/[-:]/g, '').replace('T', '-').slice(0, 13)
  await inLanes([...squares], 8, ([key, held]) =>
    put(`lines/${version}/${key}.json`, held, 'public, max-age=31536000, immutable'))
  await put('lines/index.json', {
    version,
    zoom: results[0]!.zoom,
    searched: results.map((r) => r.chunk).sort(),
    squares: Object.fromEntries([...squares].map(([key, held]) => [key, held.length])),
  }, 'public, max-age=300')
  console.log(`published ${lines.length} lines in ${squares.size} squares as ${version}`)
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
