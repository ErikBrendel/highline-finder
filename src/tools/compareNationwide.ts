import { readFile, readdir } from 'node:fs/promises'
import { join } from 'node:path'
import { mergeChunks } from '../pipeline/bestLines.js'
import { RESULTS_DIR, type ChunkResult } from '../pipeline/chunkResult.js'
import { chunkAt, chunkName } from '../pipeline/chunks.js'
import { DEFAULT_PARAMS, KEEP_PER_KM2 } from '../pipeline/params.js'
import type { Candidate } from '../shared/types.js'

/**
 * How much of the published Brandenburg search the nationwide one finds again.
 *
 *   npm run nationwide:compare [-- <folder with chunk results>]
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

/** The distance of the worse end, whichever way round fits better. */
function apart(x: Line, y: Line): number {
  const d = (p: Line['a'], q: Line['a']) => Math.hypot(p.e - q.e, p.n - q.n)
  return Math.min(Math.max(d(x.a, y.a), d(x.b, y.b)), Math.max(d(x.a, y.b), d(x.b, y.a)))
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

async function main(): Promise<void> {
  const dir = process.argv[2] ?? RESULTS_DIR
  const files = (await readdir(dir)).filter((f) => /^\d+_\d+\.json$/.test(f))
  const results = await Promise.all(
    files.map(async (f) => JSON.parse(await readFile(join(dir, f), 'utf8')) as ChunkResult),
  )
  const searched = new Set(results.map((r) => r.chunk))
  // A line belongs to the chunk its southern end is in, which is the rule the pair search uses.
  const ownerOf = ({ a, b }: Line) => {
    const first = a.n < b.n || (a.n === b.n && a.e <= b.e) ? a : b
    return chunkName(chunkAt(first.e, first.n))
  }
  const { lines } = JSON.parse(await readFile(PUBLISHED, 'utf8')) as { lines: { natural: Line[] } }
  const known = lines.natural.filter((l) => searched.has(ownerOf(l)))
  const found: Line[] = results.flatMap((r) => r.lines)
  const kept = mergeChunks(results, DEFAULT_PARAMS.dedupRadius, KEEP_PER_KM2)
  console.log(`${results.length} chunks: ${known.length} published natural lines, ${found.length} found now, ` +
    `${kept.length} of them kept as the best ${KEEP_PER_KM2} per km2`)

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
