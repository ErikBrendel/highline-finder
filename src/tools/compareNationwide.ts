import { readFile, readdir } from 'node:fs/promises'
import { join } from 'node:path'
import { apart, bestOfChunk, mergeBest } from '../pipeline/bestLines.js'
import { readStored, type ChunkResult } from '../pipeline/chunkResult.js'
import { chunkOf } from '../pipeline/chunks.js'
import { inLanes } from '../pipeline/mapterhorn.js'
import { chunksOfState } from '../pipeline/stateGround.js'
import type { Candidate } from '../shared/types.js'

/**
 * How much of the survey search of Brandenburg the nationwide one finds again.
 *
 *   npm run nationwide:compare                                 what is stored in R2
 *   npm run nationwide:compare -- <folder with chunk results>   what a changed search found here
 *
 * A published line counts as found when a new one has both its ends within `NEAR` metres of its
 * own. Only chunks that were searched are compared, and only natural lines.
 */

const NEAR = [25, 50, 100]
const PUBLISHED = new URL('../web/public/candidates.json', import.meta.url).pathname

type Line = Pick<Candidate, 'a' | 'b' | 'length' | 'exposure' | 'score' | 'canopyBlockedFraction'>

const CELL = 100
const cellOf = (e: number, n: number) => `${Math.floor(e / CELL)}_${Math.floor(n / CELL)}`

function indexEnds(lines: Line[]): Map<string, Line[]> {
  const out = new Map<string, Line[]>()
  for (const line of lines) {
    for (const end of [line.a, line.b]) {
      const key = cellOf(end.e, end.n)
      const held = out.get(key)
      if (held) held.push(line)
      else out.set(key, [line])
    }
  }
  return out
}

function nearest(line: Line, index: Map<string, Line[]>): { line: Line; apart: number } | null {
  let best: { line: Line; apart: number } | null = null
  for (let de = -1; de <= 1; de++) {
    for (let dn = -1; dn <= 1; dn++) {
      for (const other of index.get(cellOf(line.a.e + de * CELL, line.a.n + dn * CELL)) ?? []) {
        const d = apart(line, other)
        if (!best || d < best.apart) best = { line: other, apart: d }
      }
    }
  }
  return best
}

const percent = (n: number, of: number) => `${of ? Math.round((100 * n) / of) : 0} %`.padStart(6)
const quantile = (values: number[], q: number) => [...values].sort((x, y) => x - y)[Math.floor(values.length * q)] ?? NaN

function report(title: string, from: Line[], to: Line[]): void {
  const index = indexEnds(to)
  const ranked = [...from].sort((x, y) => y.score - x.score)
  console.log(`\n${title}`)
  console.log('  '.padEnd(24) + 'lines ' + NEAR.map((m) => `${m} m`.padStart(6)).join(' '))
  const row = (label: string, lines: Line[]) => {
    const hits = lines.map((l) => nearest(l, index)?.apart ?? Infinity)
    console.log(`  ${label.padEnd(20)} ${String(lines.length).padStart(6)} ` +
      NEAR.map((m) => percent(hits.filter((d) => d <= m).length, lines.length)).join(' '))
  }
  row('all', ranked)
  for (const share of [0.01, 0.1, 0.25]) row(`best ${share * 100} %`, ranked.slice(0, Math.ceil(ranked.length * share)))
}

async function resultsToCompare(dir: string | undefined): Promise<ChunkResult[]> {
  if (dir) {
    const files = (await readdir(dir)).filter((f) => /^\d+_\d+\.json$/.test(f))
    return Promise.all(files.map(async (f) => JSON.parse(await readFile(join(dir, f), 'utf8')) as ChunkResult))
  }
  const results: ChunkResult[] = []
  await inLanes(chunksOfState('Brandenburg'), 16, async (chunk) => {
    results.push(await readStored(chunk))
  })
  return results
}

async function main(): Promise<void> {
  const results = await resultsToCompare(process.argv[2])
  const searched = new Set(results.map((r) => r.chunk))
  const { lines } = JSON.parse(await readFile(PUBLISHED, 'utf8')) as { lines: { natural: Line[] } }
  const known = lines.natural.filter((l) => searched.has(chunkOf(l)))
  const found: Line[] = results.flatMap((r) => r.lines)
  const kept = mergeBest(results.map(bestOfChunk))
  console.log(`${results.length} chunks: ${known.length} published natural lines, ${found.length} found now, ` +
    `${kept.length} of them kept`)

  report('Published lines found again within', known, found)
  report('The same, among the kept lines only', known, kept)
  report('New lines that were already published within', found, known)

  const index = indexEnds(found)
  const pairs = known.flatMap((l) => {
    const hit = nearest(l, index)
    return hit && hit.apart <= 25 ? [{ was: l, now: hit.line }] : []
  })
  const change = (label: string, pick: (l: Line) => number) => {
    const d = pairs.map(({ was, now }) => pick(now) - pick(was))
    console.log(`  ${label.padEnd(16)} p10 ${quantile(d, 0.1).toFixed(2)}  median ${quantile(d, 0.5).toFixed(2)}  p90 ${quantile(d, 0.9).toFixed(2)}`)
  }
  console.log(`\nChange on the ${pairs.length} lines matched within 25 m`)
  change('score', (l) => l.score)
  change('exposure (m)', (l) => l.exposure)
  change('canopy blocked', (l) => l.canopyBlockedFraction)
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
