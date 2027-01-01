import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { bestOfChunk, mergeBest } from '../pipeline/bestLines.js'
import { readStored, SEARCH_VERSION, storedChunks } from '../pipeline/chunkResult.js'
import { chunkBounds, chunkOf, parseChunk } from '../pipeline/chunks.js'
import { COUNTRY_NAMES } from '../pipeline/stateGround.js'
import { hiddenBy, hiddenPlaces } from '../pipeline/hidden.js'
import { inLanes } from '../pipeline/mapterhorn.js'
import { put } from '../pipeline/r2.js'
import { toRow, type LinesIndex } from '../shared/foundLines.js'
import { allLinesFile, FEW_LINES, fewOf, overviewOf, toColumns, type OverviewLine, type SquareOverviews } from '../shared/overview.js'
import { areasUnder, protectedFilesAt, type ProtectedArea, type ProtectedAreas } from '../shared/protectedAreas.js'
import type { Candidate } from '../shared/types.js'

/**
 * Merges every chunk the nationwide search has stored and publishes the lines for the app.
 *
 * One file per 8 km square and the overviews of them under a new version, then the index naming it,
 * for the same reason as in osmUpload.ts.
 *
 * With --abroad it is those of all other countries together, which only developer mode loads.
 */

const ABROAD = process.argv.includes('--abroad')

const LANES = 32
const FOREVER = 'public, max-age=31536000, immutable'

const PROTECTED = new URL('../web/public/protected/', import.meta.url)
const areas = new Map<string, ProtectedArea[]>()

async function areasIn(file: string): Promise<ProtectedArea[]> {
  const known = areas.get(file)
  if (known) return known
  const at = new URL(file, PROTECTED)
  const held = existsSync(at) ? (JSON.parse(await readFile(at, 'utf8')) as ProtectedAreas).features : []
  areas.set(file, held)
  return held
}

type Published = Candidate & { protected: boolean }

async function marked(line: Candidate): Promise<Published> {
  const near = await Promise.all(protectedFilesAt(line.a, line.b).map(areasIn))
  return { ...line, protected: areasUnder(near.flat(), line.a, line.b).length > 0 }
}

const highest = (lines: Candidate[], pick: (l: Candidate) => number) =>
  Math.ceil(lines.reduce((most, l) => Math.max(most, pick(l)), 0))

async function main(): Promise<void> {
  const hidden = hiddenBy(await hiddenPlaces())
  const searched = new Set<string>()
  const outdated = new Set<string>()
  const best: Candidate[][] = []
  for (const country of ABROAD ? COUNTRY_NAMES : [undefined]) {
    const stored = await storedChunks(country)
    await inLanes([...stored], LANES, async ([chunk, version]) => {
      searched.add(chunk)
      if (version < SEARCH_VERSION) outdated.add(chunk)
      best.push(bestOfChunk(await readStored(chunk, version, country), country).filter((line) => !hidden(line)))
    })
    if (country && stored.size) console.log(`${country}: ${stored.size} chunks`)
  }
  const lines: Published[] = []
  for (const line of mergeBest(best)) lines.push(await marked(line))
  console.log(`${searched.size} chunks merged into ${lines.length} lines, ${outdated.size} chunks from before search version ${SEARCH_VERSION}`)
  console.log(`${lines.filter((l) => l.protected).length} lines touch a protected area`)

  const squares = new Map<string, Published[]>()
  for (const line of lines) {
    const held = squares.get(chunkOf(line))
    if (held) held.push(line)
    else squares.set(chunkOf(line), [line])
  }

  const version = new Date().toISOString().replace(/[-:]/g, '').replace('T', '-').slice(0, 13)
  const publish = (path: string, value: unknown, cacheControl: string) =>
    put(`lines/${ABROAD ? 'abroad/' : ''}${path}`, JSON.stringify(value), 'application/json', cacheControl)

  await inLanes([...squares], LANES, ([key, held]) => publish(`${version}/${key}.json`, held.map(toRow), FOREVER))
  const few: SquareOverviews = {}
  const all = new Map<string, SquareOverviews>()
  for (const [key, held] of squares) {
    const lines = held.map(overviewOf)
    const columns = (of: OverviewLine[]) => toColumns(of, chunkBounds(parseChunk(key)))
    few[key] = columns(fewOf(lines))
    const file = allLinesFile(key)
    all.set(file, { ...all.get(file), [key]: columns(lines) })
  }
  await publish(`${version}/${FEW_LINES}`, few, FOREVER)
  await inLanes([...all], LANES, ([file, held]) => publish(`${version}/${file}`, held, FOREVER))
  const index: LinesIndex = {
    version,
    searched: [...searched].sort(),
    outdated: [...outdated].sort(),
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
