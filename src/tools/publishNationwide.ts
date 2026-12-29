import { bestOfChunk, mergeBest } from '../pipeline/bestLines.js'
import { readStored, SEARCH_VERSION, storedChunks } from '../pipeline/chunkResult.js'
import { chunkBounds, chunkOf, parseChunk } from '../pipeline/chunks.js'
import { inLanes } from '../pipeline/mapterhorn.js'
import { put } from '../pipeline/r2.js'
import { toRow, type LinesIndex } from '../shared/foundLines.js'
import { overviewOf, toColumns, type SquareOverviews } from '../shared/overview.js'
import type { Candidate } from '../shared/types.js'

/**
 * Merges every chunk the nationwide search has stored and publishes the lines for the app.
 *
 * One file per 8 km square and one overview of every line under a new version, then the index naming it,
 * for the same reason as in osmUpload.ts.
 */

const LANES = 32
const FOREVER = 'public, max-age=31536000, immutable'

const highest = (lines: Candidate[], pick: (l: Candidate) => number) =>
  Math.ceil(lines.reduce((most, l) => Math.max(most, pick(l)), 0))

async function main(): Promise<void> {
  const stored = await storedChunks()
  const searched = [...stored.keys()].sort()
  const outdated = searched.filter((chunk) => stored.get(chunk)! < SEARCH_VERSION)
  const best: Candidate[][] = []
  await inLanes(searched, LANES, async (chunk) => {
    best.push(bestOfChunk(await readStored(chunk, stored.get(chunk))))
  })
  const lines = mergeBest(best)
  console.log(`${searched.length} chunks merged into ${lines.length} lines, ${outdated.length} chunks from before search version ${SEARCH_VERSION}`)

  const squares = new Map<string, Candidate[]>()
  for (const line of lines) {
    const held = squares.get(chunkOf(line))
    if (held) held.push(line)
    else squares.set(chunkOf(line), [line])
  }

  const version = new Date().toISOString().replace(/[-:]/g, '').replace('T', '-').slice(0, 13)
  const publish = (path: string, value: unknown, cacheControl: string) =>
    put(`lines/${path}`, JSON.stringify(value), 'application/json', cacheControl)

  await inLanes([...squares], LANES, ([key, held]) => publish(`${version}/${key}.json`, held.map(toRow), FOREVER))
  const overview: SquareOverviews = Object.fromEntries(
    [...squares].map(([key, held]) => [key, toColumns(held.map(overviewOf), chunkBounds(parseChunk(key)))]),
  )
  await publish(`${version}/overview.json`, overview, FOREVER)
  const index: LinesIndex = {
    version,
    searched,
    outdated,
    squares: Object.fromEntries([...squares].map(([key, held]) => [key, held.length])),
    ranges: {
      score: highest(lines, (l) => l.score),
      length: highest(lines, (l) => l.length),
      exposure: highest(lines, (l) => l.exposure),
    },
  }
  await publish('index.json', index, 'public, max-age=300')
  console.log(`published ${squares.size} squares as ${version}`)
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
