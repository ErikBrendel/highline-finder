import { spawnSync } from 'node:child_process'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { tileKm } from '../shared/geo.js'
import { Grid } from '../shared/grid.js'
import type { Candidate, Params } from '../shared/types.js'
import { WaterMask } from '../shared/water.js'
import { estimateCanopy } from '../web/canopyMap.js'
import { publishable } from './bestLines.js'
import { RESULTS_DIR, SEARCH_VERSION, storedChunks, storeResult, type ChunkResult } from './chunkResult.js'
import { fillCanopyGaps } from './canopyGaps.js'
import { chunkArea, parseChunk } from './chunks.js'
import { dropField, tilesWorthLoading } from './coarse.js'
import { locate, pairsOf } from './lines.js'
import { inLanes, loadMapterhorn } from './mapterhorn.js'
import { TERRAIN_ZOOM } from '../shared/mapterhorn.js'
import { packAnchors, scanAnchors } from './openness.js'
import { ensureRoads, raiseOntoFootprints } from './osmDisk.js'
import { pairInParallel, refineInParallel, scoreInParallel } from './parallel.js'
import { DEFAULT_PARAMS } from './params.js'
import { Pool } from './pool.js'
import { corridorTiles } from './raster.js'
import type { Box } from './regions.js'
import { loadRoads } from './roads.js'
import { shipped } from './shipped.js'
import { chunksOfState } from './stateGround.js'

/**
 * The search on data every state has, one 8 km chunk at a time.
 *
 * Same stages as run.ts, on other rasters: Mapterhorn's terrain instead of a state's own, the
 * canopy height map instead of a surface model, OpenStreetMap's buildings instead of a city model.
 * Roofs are obstacles only, so every line is a natural one.
 *
 *   npm run nationwide -- 52_729 53_731            these chunks
 *   npm run nationwide -- --states Sachsen,Berlin   every chunk holding some of these states
 *   npm run nationwide -- --states Sachsen --part 3/20   every 20th of them, from the third
 *   npm run nationwide -- --zoom 14 52_729         on the 3 m tiles instead of the 0.75 m ones
 *   npm run nationwide -- --store --states Sachsen   into R2, and only the chunks not in there at SEARCH_VERSION
 *
 * One file per chunk, in data/nationwide/ without --store, holding the distinct lines among the most
 * promising pairs. Which of them are worth showing is decided when the chunks are merged. Only those
 * that rule would show are refined, so a looser one shows some lines at their unrefined place.
 */

const COARSE_ZOOM = 12
const NO_ROOF = { covers: () => false }

const ATTEMPTS = 4

/** A single dropped request would otherwise cost the whole chunk. */
async function persistently<T>(run: () => Promise<T>): Promise<T> {
  for (let attempt = 1; attempt < ATTEMPTS; attempt++) {
    try {
      return await run()
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 2000 * 2 ** attempt))
    }
  }
  return run()
}

/** The ground with the canopy map's trees on it, for these 1 km tiles. */
async function loadCanopy(ground: Grid, tiles: Set<string>): Promise<Grid> {
  const surface = Grid.shared(ground.w, ground.h, ground.e0, ground.n1, ground.res)
  const side = 1000 / ground.res
  let filled = 0
  await inLanes([...tiles], 12, async (tile) => {
    const [e, n] = tileKm(tile).map((km) => km * 1000) as [number, number]
    const col = (e - ground.e0) / ground.res
    const row = (ground.n1 - n) / ground.res - side
    if (col < 0 || row < 0 || col + side > ground.w || row + side > ground.h) return
    const bare = Grid.filled(side, side, e, n + 1000, ground.res)
    for (let r = 0; r < side; r++) {
      const from = (row + r) * ground.w + col
      bare.data.set(ground.data.subarray(from, from + side), r * side)
    }
    const treed = Grid.filled(side, side, e, n + 1000, ground.res)
    await persistently(() => estimateCanopy(bare, treed))
    if (await persistently(() => fillCanopyGaps(bare, treed))) filled++
    for (let r = 0; r < side; r++) {
      surface.data.set(treed.data.subarray(r * side, (r + 1) * side), (row + r) * ground.w + col)
    }
  })
  if (filled) console.log(`canopy map has gaps in ${filled} of ${tiles.size} tiles`)
  return surface
}

async function searchChunk(chunk: string, zoom: number, p: Params): Promise<ChunkResult> {
  const area = chunkArea(parseChunk(chunk))
  const bbox: Box = area.bbox
  const seconds: Record<string, number> = {}
  const timed = async <T>(name: string, run: () => T | Promise<T>): Promise<T> => {
    const from = performance.now()
    const out = await run()
    seconds[name] = Math.round((performance.now() - from) / 100) / 10
    return out
  }
  const counts = { tiles: 0, anchors: 0, pairs: 0, feasible: 0, distinct: 0 }
  const result = (lines: Candidate[]): ChunkResult => ({
    searchVersion: SEARCH_VERSION, chunk, zoom, generatedAt: new Date().toISOString(), seconds, counts,
    lines: lines.map((line) => {
      const { crossings: _, ...rest } = shipped(locate(line))
      return rest
    }),
  })

  const coarse = await timed('coarse', () => loadMapterhorn(bbox, p.maskRes, COARSE_ZOOM))
  const tiles = tilesWorthLoading(dropField(coarse, p.maskRadius), p.maskMinDrop, p.maskMinCoverage, p.maxLength)
  counts.tiles = tiles.size
  if (!tiles.size) return result([])

  const ground = await timed('terrain', () => loadMapterhorn(bbox, 1, zoom, tiles))
  const roofs = await timed('buildings', () => raiseOntoFootprints(ground, bbox))
  const anchors = await timed('scan', () => scanAnchors(ground, p, roofs, NO_ROOF).anchors)
  counts.anchors = anchors.length
  if (!anchors.length) return result([])

  const water = await timed('roads', async () => {
    await ensureRoads(bbox)
    const mask = WaterMask.shared(ground)
    mask.add((await loadRoads(bbox)).water)
    mask.dropBanks(ground)
    return mask
  })
  const pool = new Pool({ ground: ground.share(), roofs: roofs.share(), water: water.share(), bbox, params: p })
  try {
    const table = packAnchors(anchors, p.sectorCount)
    const found = await timed('pairs', () => pairInParallel(pool, table, area.owns!))
    counts.pairs = found.count
    if (!found.count) return result([])

    const crossed = corridorTiles(pairsOf(table, found.pairs), p.refineRadius + p.profileStep)
    const surface = await timed('canopy', () => loadCanopy(ground, crossed))
    await pool.broadcast({ kind: 'surface', grid: surface.share() })
    const scored = await timed('score', () => scoreInParallel(pool, table, found, p, true))
    counts.feasible = scored.pairsFeasible
    counts.distinct = scored.candidates.length
    const best = publishable(scored.candidates)
    const refined = await timed('refine', () => refineInParallel(pool, best))
    const chosen = new Set(best)
    return result([...refined.candidates, ...scored.candidates.filter((line) => !chosen.has(line))])
  } finally {
    await pool.close()
  }
}

interface Asked {
  zoom: number
  store: boolean
  chunks: string[]
}

function asked(args: string[]): Asked {
  const value = (flag: string) => {
    const at = args.indexOf(flag)
    return at < 0 ? null : args.splice(at, 2)[1] ?? null
  }
  const zoom = Number(value('--zoom') ?? TERRAIN_ZOOM)
  const states = value('--states')
  const [nth, of] = (value('--part') ?? '1/1').split('/').map(Number) as [number, number]
  const store = args.includes('--store')
  const chunks = states ? [...new Set(states.split(',').flatMap(chunksOfState))] : args.filter((a) => a !== '--store')
  return { zoom, store, chunks: chunks.filter((_, i) => i % of === nth - 1) }
}

async function searchOne(chunk: string, { zoom, store }: Asked): Promise<void> {
  const out = await searchChunk(chunk, zoom, DEFAULT_PARAMS)
  if (store) await storeResult(out)
  else await writeFile(join(RESULTS_DIR, `${chunk}.json`), JSON.stringify(out))
  console.log(`${chunk}: ${out.lines.length} lines`, JSON.stringify(out.counts), JSON.stringify(out.seconds))
}

/** Each chunk in a process of its own, so one that runs out of memory costs only itself. */
async function searchEach({ zoom, store, chunks }: Asked): Promise<void> {
  const done = store ? await storedChunks() : new Map<string, number>()
  // Shuffled, so a chunk that takes the whole machine down does not stop every run at the same place.
  const missing = chunks
    .filter((chunk) => done.get(chunk) !== SEARCH_VERSION)
    .map((chunk) => [Math.random(), chunk] as const)
    .sort(([a], [b]) => a - b)
    .map(([, chunk]) => chunk)
  console.log(`${missing.length} of ${chunks.length} chunks to search`)
  for (const [i, chunk] of missing.entries()) {
    console.log(`${i + 1}/${missing.length}`)
    const args = [...process.execArgv, process.argv[1]!, '--zoom', String(zoom), ...(store ? ['--store'] : []), chunk]
    const { status, signal } = spawnSync(process.execPath, args, { stdio: 'inherit' })
    if (status === 0) continue
    console.error(`${chunk} failed (${signal ?? `exit code ${status}`})`)
    process.exitCode = 1
  }
}

async function main(): Promise<void> {
  const wanted = asked(process.argv.slice(2))
  await mkdir(RESULTS_DIR, { recursive: true })
  if (wanted.chunks.length === 1) return searchOne(wanted.chunks[0]!, wanted)
  return searchEach(wanted)
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
