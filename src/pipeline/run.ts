import { mkdir, writeFile } from 'node:fs/promises'
import { tilesForBounds } from '../shared/geo.js'
import { corridorTiles, loadProduct } from './raster.js'
import { raiseOntoBuildings, tileBuildings } from './buildings.js'
import { loadRoads } from './roads.js'
import { WaterMask } from '../shared/water.js'
import { readRegion, writeRegion } from './regionCache.js'
import {
  dropField,
  loadCoarse,
  tilesWithRoofAnchors,
  tilesWorthLoading,
} from './coarse.js'
import { packAnchors, scanAnchors } from './openness.js'
import { dedupe, endpointsOf, locate, pairsOf, thinCrossings } from './lines.js'
import { shipped } from './shipped.js'

/**
 * The largest value in the set, rounded up, never below `floor`.
 *
 * Reduced rather than spread into Math.max: at tens of thousands of lines, spreading that many
 * arguments overflows the call stack.
 */
const ceilOver = (of: Candidate[], pick: (c: Candidate) => number, floor: number) =>
  Math.ceil(of.reduce((m, c) => Math.max(m, pick(c)), floor))
import { HOTSPOT_RADIUS, hotspotArrays } from './hotspots.js'
import type { Grid } from '../shared/grid.js'
import { DEFAULT_AOIS, DEFAULT_CHUNKS, DEFAULT_PARAMS, URBAN_AREAS } from './params.js'
import { boxOf, contains, recomputes, workAreas, type WorkArea } from './regions.js'
import { chunkArea, parseChunk } from './chunks.js'
import { record, renderReport, stage } from './report.js'
import { Pool, poolSize } from './pool.js'
import { pairInParallel, refineInParallel, scoreInParallel } from './parallel.js'
import { enablePhases } from '../shared/phases.js'
import { LINE_KINDS, byKind } from '../shared/types.js'
import type {
  Aoi,
  ByKind,
  Candidate,
  Dataset,
  Hotspots,
  Params,
  Region,
} from '../shared/types.js'

/**
 * Runs with a raised heap; see the `pipeline` script in package.json.
 *
 * Node defaults to about 4.5 GB of old space regardless of the machine, and a region holds every
 * candidate it found until dedup has run -- dedup needs to see them all at once, so that is
 * inherent rather than sloppy. A chunk in the Lausitz mining country, where 8 % of scanned points
 * pass the drop test against the usual 0.3-3 %, ran that out during scoring. Twelve gigabytes of a
 * thirty-four gigabyte machine is a limit chosen rather than inherited. The rasters do not compete
 * for it: they live on SharedArrayBuffers, which are external memory.
 *
 * It used to hold every *line endpoint* as well -- two objects per feasible line, ten million of
 * them on a statewide pass, built inside the worker threads and pooled across them for the spot
 * layer. That was the bulk of what ran the heap out, and the layer is now clustered from the
 * deduped lines instead, so none of it is allocated at all.
 */

/**
 * CLI entry point. Writes src/web/public/candidates.json, which is the only artefact the web app
 * needs -- the app is a static viewer over precomputed results and never talks to the pipeline.
 *
 * Each work area is rasterised, searched and refined on its own, and the results are pooled and
 * deduped once at the end. Grids are the expensive thing here -- an 18 km2 area is ~75 MB per
 * layer -- so they are scoped to one iteration and dropped before the next area loads.
 *
 * Override the AOIs with: npm run pipeline -- <south> <west> <north> <east> [<south> ... ]
 */

const OUT = new URL('../web/public/candidates.json', import.meta.url).pathname
const META_OUT = new URL('../web/public/meta.json', import.meta.url).pathname
const HOTSPOTS_OUT = new URL('../web/public/hotspots.json', import.meta.url).pathname

/**
 * Everything one region contributes, in a form that survives a round trip through JSON.
 *
 * Changing this shape means bumping `FORMAT` in regionCache.ts. Nothing checks the code any more,
 * so a field added here without that is a field the next run reads as undefined out of a cache
 * written before it existed.
 *
 * Serialisable on purpose: regions are independent, so a region whose inputs have not changed is
 * read back from disk instead of recomputed. Endpoints are parallel arrays rather than objects
 * because there are millions of them and the key names would otherwise be most of the file.
 */
interface AreaResult {
  region: Region
  candidates: Candidate[]
  improved: number
  totalGain: number
  find: {
    pairsInRange: number
    pairsSectorPassed: number
    pairsLevelEnough: number
    pairsFeasible: number
    candidatesAfterDedup: number
  }
}

const pctOf = (n: number, d: number) => (d ? `${((n / d) * 100).toFixed(1)}%` : 'n/a')

/**
 * Stage numbers are deliberately absent from the labels.
 *
 * They were `[4/6]` and there were nine of them, because every split of a stage meant renumbering
 * every label after it and that is the edit nobody makes. The report prints them in order anyway,
 * which is the only thing the numbers were for.
 */
async function searchArea(area: WorkArea, p: Params, label: string): Promise<AreaResult> {
  const { bbox, boxes } = area

  /**
   * Where a roof may be stood on.
   *
   * Never null: an empty URBAN_AREAS means no roof anywhere is anchorable, which is the whole point
   * of the list. Passing null for an empty list would have meant the opposite -- anchor on every
   * roof in the state -- and did, until a chunk that is 100 % rooftop lines came back unchanged.
   */
  const urbanBoxes = URBAN_AREAS.map(boxOf)
  const urban = { covers: (e: number, n: number) => urbanBoxes.some((b) => contains(b, e, n)) }

  const countValid = (g: Grid, atLeast = -Infinity) => {
    let n = 0
    for (const v of g.data) if (!Number.isNaN(v) && v >= atLeast) n++
    return n
  }

  const coarse = await stage(
    `coarse terrain, 10 m (${label})`,
    () => loadCoarse(bbox, p.maskRes),
    (g) => ({ to: [countValid(g), 'cells'] }),
  )
  const allTiles = tilesForBounds(bbox.minE, bbox.minN, bbox.maxE, bbox.maxN)
  const valid = countValid(coarse)
  /**
   * Every tile's buildings, before anything decides which terrain to load.
   *
   * The same requests raising used to make, moved ahead of the decision they turn out to belong in:
   * the terrain rule reads bare earth and is blind to a building on flat ground, which is where
   * every urban line in this dataset lives.
   */
  const faces = await stage(
    `city model, every tile (${label})`,
    () => tileBuildings(allTiles),
    (f) => ({ from: [allTiles.length, 'tiles'], to: [f.size, 'carry a building'] }),
  )
  const drop = await stage(
    'drop field',
    () => dropField(coarse, p.maskRadius),
    (g) => ({
      from: [valid, 'cells'],
      to: [countValid(g, p.maskMinDrop), `cells >=${p.maskMinDrop}m`],
    }),
  )
  const byTerrain =
    p.maskMinDrop > 0
      ? tilesWorthLoading(drop, p.maskMinDrop, p.maskMinCoverage, p.maxLength)
      : null
  const byRoof = byTerrain && tilesWithRoofAnchors(faces, coarse, p, p.maxLength, urban)
  const wantedTiles = byTerrain && byRoof ? new Set([...byTerrain, ...byRoof]) : null
  const groundTiles = wantedTiles ? allTiles.filter((t) => wantedTiles.has(t)) : allTiles
  const roofOnly = byTerrain && byRoof
    ? allTiles.filter((t) => byRoof.has(t) && !byTerrain.has(t)).length
    : 0
  record('terrain tile choice', {
    from: [allTiles.length, 'tiles'],
    to: [groundTiles.length, 'worth loading'],
    steps: [['for their buildings alone', roofOnly]],
  })
  console.log(
    `  ${drop.w}x${drop.h} @${p.maskRes}m, ${groundTiles.length} of ${allTiles.length} terrain ` +
      `tiles worth loading: ${byTerrain ? allTiles.filter((t) => byTerrain.has(t)).length : allTiles.length} ` +
      `for a fall of >=${p.maskMinDrop}m within ${p.maskRadius}m, ${roofOnly} more for a roof alone`,
  )

  const ground = await stage(
    `terrain rasters (${label})`,
    () => loadProduct('dgm', bbox, 1, wantedTiles ?? undefined),
    (g) => ({ from: [groundTiles.length, 'tiles'], to: [g.extent().valid, 'cells'] }),
  )
  const ext = ground.extent()
  console.log(
    `  ground grid ${ground.w}x${ground.h} @1m, ${ext.valid} valid cells, ` +
      `${ext.min.toFixed(2)}..${ext.max.toFixed(2)} m (relief ${(ext.max - ext.min).toFixed(1)} m)`,
  )

  /**
   * Ground here means what an anchor could stand on, which includes roofs -- so the city model is
   * folded into the grid rather than applied as a later correction. It costs 5-50 KB a tile and
   * nothing at all where there are no buildings; see buildings.ts for why it is not derived from
   * the surface model.
   *
   * Every tile is probed, not just the ones the pre-pass kept: what a skipped tile holds is the
   * only way to see what judging tiles on bare earth costs. Only the kept ones are raised.
   */
  const buildings = await stage(
    'buildings raised onto the terrain',
    () => raiseOntoBuildings(ground, faces, new Set(groundTiles)),
    (b) => ({ from: [b.tiles.length, 'built-up tiles'], to: [b.mask.count(), 'roof cells'] }),
  )
  const roofs = buildings.mask
  const skippedWithRoofs = [...buildings.cellsPerTile]
    .filter(([tile, cells]) => cells > 0 && !groundTiles.includes(tile))
  console.log(
    `  ${buildings.tiles.length} of ${allTiles.length} tiles carry a building, ` +
      `ground raised at ${roofs.count()} cells`,
  )
  if (skippedWithRoofs.length) {
    // The coarse pre-pass judges a tile on bare earth, so this is what that costs: ground the
    // search never looked at, that has something standing on it worth anchoring to. See ROADMAP.
    const cells = skippedWithRoofs.reduce((s, [, c]) => s + c, 0)
    console.log(
      `  ${skippedWithRoofs.length} tiles the pre-pass skipped carry ${cells} roof cells anyway`,
    )
  }

  // Ground merged in between two AOIs is read for profiles but never searched.
  const inAoi = (a: { e: number; n: number }) => boxes.some((b) => contains(b, a.e, a.n))
  const scan = await stage(
    'openness scan',
    () => {
      const found = scanAnchors(ground, p, roofs, urban)
      return { ...found, inside: found.anchors.filter(inAoi) }
    },
    (r) => ({
      from: [r.scanned, 'points'],
      to: [r.inside.length, 'anchors'],
      steps: [
        ['on a roof outside an urban area, so not searched', r.skippedRoof],
        [`falls >=${p.minDropDepth}m within ${p.dropSearchRadius}m`, r.passedDropTest],
        ['some direction open', r.anchors.length],
        ['inside an AOI', r.inside.length],
      ],
    }),
  )
  const anchors = scan.inside
  const meanOpen = anchors.length
    ? anchors.reduce((s, a) => s + a.openCount, 0) / anchors.length
    : 0
  console.log(
    `  ${scan.scanned} points @${p.anchorStep}m -> ${scan.passedDropTest} with a drop ` +
      `(${pctOf(scan.passedDropTest, scan.scanned)}) -> ${anchors.length} anchors, ` +
      `mean ${meanOpen.toFixed(1)}/${p.sectorCount} open sectors`,
  )

  /**
   * The road network. Read from the committed blocks rather than fetched, so this costs a few
   * hundred milliseconds and nothing at all from any third party -- see src/pipeline/roads.ts.
   * Loaded for the whole region rather than per corridor, since it is cheap enough not to bother.
   */
  const roads = await stage(
    'road network',
    () => loadRoads(bbox),
    (r) => ({ from: [r.blocks, 'blocks'], to: [r.index.segments, 'segments'] }),
  )
  console.log(
    `  ${roads.ways.toLocaleString()} ways in ${roads.index.segments.toLocaleString()} segments ` +
      `from ${roads.blocks}/${roads.wanted} blocks  ` +
      `(${Object.entries(roads.byTier).map(([t, n]) => `${n} ${t}`).join(', ')})`,
  )
  /**
   * Water, rasterised onto the terrain grid so a sample can ask about it as cheaply as it asks the
   * elevation. Islands are punched back out -- a wooded island in a lake is ground with trees on
   * it, and offering a line one metre of clearance over it would be exactly backwards.
   */
  const water = await stage(
    'water rasterised',
    () => {
      const mask = WaterMask.shared(ground)
      mask.add(roads.water)
      mask.dropBanks(ground)
      return mask
    },
    (mask) => ({ from: [roads.water.rings.length, 'outlines'], to: [mask.cells, 'water cells'] }),
  )
  console.log(
    `  ${roads.water.rings.length.toLocaleString()} water outlines with ` +
      `${roads.water.islands.length.toLocaleString()} islands, ` +
      `${(water.cells / 1e6).toFixed(1)}M cells of the grid under water`,
  )
  /**
   * The pool, opened once the rasters exist and closed when the region is done.
   *
   * Started here rather than at the top of the run because a worker needs the terrain grid to
   * adopt, and it outlives all three parallel stages so the grids and the road index are paid for
   * once rather than per stage. The surface model is sent later, since which of its tiles are worth
   * fetching is decided by the pair search these workers are about to run.
   */
  const pool = new Pool({
    ground: ground.share(),
    roofs: roofs.share(),
    water: water.share(),
    bbox,
    params: p,
  })
  console.log(`  ${poolSize()} worker threads on the pair search, profiles and refinement`)
  const table = packAnchors(anchors, p.sectorCount)

  try {
    const found = await stage(
      'pairing and terrain gate',
      () => pairInParallel(pool, table, area.owns ?? null),
      (r) => ({
        from: [anchors.length, 'anchors'],
        to: [r.count, 'pairs'],
        steps: [
          ['within length range', r.pairsInRange],
          ['both ends open that way', r.pairsSectorPassed],
          ['level enough to rig', r.pairsLevelEnough],
          ['clears the terrain', r.count],
        ],
      }),
    )

    /**
     * The surface model is fetched here rather than alongside the terrain, and only for the tiles the
     * surviving corridors cross. It is 33 MB per square kilometre against the terrain model's 1.4 MB,
     * and canopy is never a hard constraint -- so paying for it over the whole area of interest buys
     * canopy figures for ground no line ever crosses.
     */
    const wanted = corridorTiles(pairsOf(table, found.pairs), p.refineRadius + p.profileStep)
    const used = allTiles.filter((t) => wanted.has(t))
    record('surface tile choice', {
      from: [allTiles.length, 'tiles'],
      to: [used.length, 'carry a line'],
    })
    console.log(
      `  ${used.length} of ${allTiles.length} tiles carry a line ` +
        `(~${used.length * 33} MB instead of ~${allTiles.length * 33} MB)`,
    )
    const surface = await stage(
      'surface rasters',
      () => loadProduct('bdom', bbox, 1, wanted),
      (g) => ({ from: [used.length, 'tiles'], to: [g.extent().valid, 'cells'] }),
    )
    console.log(`  surface grid ${surface.w}x${surface.h} @1m (bDOM 0.2m, max-downsampled)`)
    await pool.broadcast({ kind: 'surface', grid: surface.share() })

    const r = await stage(
      'profiles and score',
      () => scoreInParallel(pool, table, found, p, false),
      (out) => ({
        from: [found.count, 'pairs'],
        to: [out.candidatesAfterDedup, 'distinct'],
        steps: [['feasible after profile', out.pairsFeasible]],
      }),
    )
    const rejected = Object.entries(r.rejects).sort((x, y) => y[1] - x[1])
    if (rejected.length) {
      console.log(`  rejected by  ${rejected.map(([why, n]) => `${n} ${why}`).join(', ')}`)
    }

    const ref = await stage(
      'local refinement',
      () => refineInParallel(pool, r.candidates),
      (out) => ({
        from: [r.candidates.length, 'distinct'],
        to: [out.improved, 'improved'],
        steps: [['line evaluations spent', out.evaluations]],
      }),
    )
    const gain = ref.improved ? ref.totalGain / ref.improved : 0
    console.log(
      `  ${ref.improved}/${r.candidates.length} improved from ${ref.evaluations} evaluations, ` +
        `mean +${gain.toFixed(2)} score`,
    )

    const thinned = await stage(
      'thinning crossed-out meshes',
      () => thinCrossings(ref.candidates, p.maxCrossings, p.keepBest),
      (out) => ({ from: [ref.candidates.length, 'distinct'], to: [out.length, 'kept'] }),
    )

    return {
      region: {
        // Identity, filled in by the caller for the same reason `generatedAt` is: it belongs to the
        // work area rather than to anything the search found, so a record written before these
        // fields existed still gets them.
        id: '',
        aois: area.aois,
        owns25833: null,
        bbox25833: bbox,
        width: Math.round(bbox.maxE - bbox.minE),
        height: Math.round(bbox.maxN - bbox.minN),
        groundMin: Math.round(ext.min * 100) / 100,
        groundMax: Math.round(ext.max * 100) / 100,
        anchorsScanned: scan.scanned,
        anchorsKept: anchors.length,
        // Overwritten by the caller, which is the only place that knows whether this came from a
        // cache and when that cache was written.
        generatedAt: '',
      },
      candidates: thinned,
      improved: ref.improved,
      totalGain: ref.totalGain,
      find: {
        pairsInRange: r.pairsInRange,
        pairsSectorPassed: r.pairsSectorPassed,
        pairsLevelEnough: r.pairsLevelEnough,
        pairsFeasible: r.pairsFeasible,
        candidatesAfterDedup: r.candidatesAfterDedup,
      },
    }
  } finally {
    await pool.close()
  }
}

/**
 * What the command line asked to be recomputed.
 *
 * Rectangles and chunks *select* rather than replace what is searched. Replacing made the obvious
 * move -- "just rebuild Sperenberg" -- quietly destructive: the run wrote a dataset containing
 * Sperenberg and nothing else. Every area always reaches the output, from cache if it is not named.
 *
 * The two selections are separate on purpose. A rectangle names areas of interest and can never
 * touch a chunk; `--chunk` names chunks and can never touch an area of interest. Ground can
 * therefore be moved from one mechanism to the other a piece at a time, with each side rebuilt
 * only when it is asked for.
 *
 * Nothing named means nothing recomputed, because a region that has been computed stays computed.
 * `--all` rebuilds the lot, which is what to reach for after a change to the search itself -- the
 * cache no longer notices those on its own. See regionCache.ts.
 *
 * `--hotspots` searches nothing at all and rewrites only hotspots.json, from the lines the region
 * caches already hold. For iterating on the spot layer -- its thresholds, its radius, what it
 * carries -- without touching the line list or the anchor dump. A whole state's worth takes about
 * a second, because it is the same lines the viewer already draws, clustered.
 *
 *   npm run pipeline                                    keep everything, search what has no cache
 *   npm run pipeline -- 52.13 13.36 52.14 13.39         that area of interest
 *   npm run pipeline -- --chunk 53_729 --chunk 52_729   those chunks
 * `--before` names an instant and rebuilds every region computed before it, oldest first. A region
 * is kept until it is asked for, which is what makes a statewide dataset affordable and also what
 * lets it drift: the search has changed since the earliest of these were written, and nothing in a
 * region file notices. Point it at the commit that last changed what the search produces and the
 * dataset catches up with itself, worst first, so an interrupted run has fixed the most out of date
 * ground rather than an arbitrary slice of it.
 *
 *   npm run pipeline                                    keep everything, search what has no cache
 *   npm run pipeline -- 52.13 13.36 52.14 13.39         that area of interest
 *   npm run pipeline -- --chunk 53_729 --chunk 52_729   those chunks
 *   npm run pipeline -- --all                           everything
 *   npm run pipeline -- --before 2026-08-29             everything older than that
 *   npm run pipeline -- --hotspots                      re-cluster, write hotspots.json alone
 */
interface Asked {
  all: boolean
  rects: Aoi[]
  /** Work-area ids, so the check against a chunk area is an identity test and not a parse. */
  chunks: Set<string>
  /** ISO instant, or null. Regions older than this are rebuilt. */
  before: string | null
  hotspotsOnly: boolean
}

function askedFor(args: string[]): Asked {
  const chunks = new Set<string>()
  let before: string | null = null
  const rest: string[] = []
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--all' || args[i] === '--hotspots') continue
    if (args[i] === '--before') {
      const when = args[++i]
      const at = when ? new Date(when) : new Date('')
      if (Number.isNaN(at.getTime())) {
        throw new Error(`--before needs a date, like --before 2026-08-29: got ${when ?? 'nothing'}`)
      }
      before = at.toISOString()
      continue
    }
    if (args[i] === '--chunk') {
      const name = args[++i]
      if (!name) throw new Error('--chunk needs a name, like --chunk 53_729')
      chunks.add(chunkArea(parseChunk(name)).id)
      continue
    }
    rest.push(args[i]!)
  }
  const argv = rest.map(Number)
  const rects: Aoi[] = []
  if (argv.length && argv.length % 4 === 0 && argv.every((v) => Number.isFinite(v))) {
    for (let i = 0; i < argv.length; i += 4) {
      rects.push({ south: argv[i]!, west: argv[i + 1]!, north: argv[i + 2]!, east: argv[i + 3]! })
    }
  } else if (argv.length) {
    throw new Error(`not four numbers per rectangle: ${rest.join(' ')}`)
  }
  const hotspotsOnly = args.includes('--hotspots')
  if (hotspotsOnly && (args.includes('--all') || chunks.size || rects.length || before)) {
    throw new Error('--hotspots searches nothing, so naming ground to rebuild contradicts it')
  }
  return { all: args.includes('--all'), rects, chunks, before, hotspotsOnly }
}

async function main() {
  const started = Date.now()
  enablePhases()
  const p = DEFAULT_PARAMS
  const aois = DEFAULT_AOIS
  /**
   * Areas of interest first, then chunks, and never merged with each other: an area of interest is
   * rasterised whole while a chunk is one square of a fixed lattice, and unioning the two would
   * dissolve exactly the property the lattice exists for.
   */
  const chunks = DEFAULT_CHUNKS.map((name) => chunkArea(parseChunk(name)))
  const drawn = workAreas(aois, p.maxLength)
  const areas = [...drawn, ...chunks]
  const asked = askedFor(process.argv.slice(2))
  /**
   * When each cached region was computed, filled in by the scan below before anything reads it.
   *
   * Both the `--before` selection and the order the work is done in come off this. A region with no
   * cache is absent, which reads as older than any instant -- it has never been computed, so there
   * is nothing about it that is up to date.
   */
  const vintage = new Map<string, string>()
  const stale = (area: WorkArea) => asked.before !== null && (vintage.get(area.id) ?? '') < asked.before
  const wanted = (area: WorkArea) =>
    !asked.hotspotsOnly &&
    (asked.all ||
      stale(area) ||
      (area.kind === 'chunk'
        ? asked.chunks.has(area.id)
        : recomputes(area, asked.rects.length ? asked.rects : null)))

  /**
   * Ground claimed by both mechanisms is searched twice, which costs the time but not the answer:
   * the anchor lattice is fixed to the projection, so both runs find the same lines and dedup
   * collapses them -- and the spot layer is clustered from those same deduped lines, so it cannot
   * double-count either. Worth saying out loud so the wasted half of the work is not a surprise.
   */
  const clashes = chunks.filter((c) =>
    drawn.some((a) =>
      a.boxes.some((b) =>
        b.minE < c.owns!.maxE && c.owns!.minE < b.maxE &&
        b.minN < c.owns!.maxN && c.owns!.minN < b.maxN)))
  if (clashes.length) {
    console.log(
      `\n!! ${clashes.length} chunk(s) overlap an area of interest: ` +
        `${clashes.map((c) => c.id).join(', ')}\n` +
        `   The results are unaffected; the overlapping ground is simply searched twice.`,
    )
  }

  console.log(`${aois.length} AOI(s) in ${areas.length} region(s):`)
  for (const area of areas) {
    const { bbox } = area
    console.log(
      `  ${area.aois.map((a) => `${a.south},${a.west}..${a.north},${a.east}`).join(' + ')}\n` +
        `    EPSG:25833 E ${bbox.minE.toFixed(0)}..${bbox.maxE.toFixed(0)} ` +
        `N ${bbox.minN.toFixed(0)}..${bbox.maxN.toFixed(0)} ` +
        `(${(bbox.maxE - bbox.minE).toFixed(0)} x ${(bbox.maxN - bbox.minN).toFixed(0)} m, ` +
        `${(((bbox.maxE - bbox.minE) * (bbox.maxN - bbox.minN)) / 1e6).toFixed(1)} km2)`,
    )
  }

  const regions: Region[] = []
  const refinedAll: Candidate[] = []
  const totals = {
    anchorsScanned: 0,
    anchorsKept: 0,
    pairsInRange: 0,
    pairsSectorPassed: 0,
    pairsLevelEnough: 0,
    pairsFeasible: 0,
    candidatesAfterDedup: 0,
    refinedCount: 0,
    refineGain: 0,
  }

  /**
   * Clusters the pooled cells and writes hotspots.json.
   *
   * Its own step because `--hotspots` runs it and nothing else. Every figure it needs is in the
   * line list, and the line list is what a region file stores, so the layer can be rebuilt from
   * cached regions without searching or fetching anything.
   *
   * Clustered across the pooled lines rather than per region, so a spot straddling two of them is
   * one spot -- but once per kind, because a place where both a natural and an urban line work
   * really is two answers: a spot only appears in a layer if that kind of line can actually be
   * rigged there, which is what makes switching the filter mean something.
   */
  const emitHotspots = async (
    lines: Candidate[], timed: typeof stage, say: (line: string) => void,
  ) => {
    const ends = lines.flatMap(endpointsOf)
    const hotspots: Hotspots = await timed('hotspot clustering', () => ({
      radius: HOTSPOT_RADIUS,
      ...byKind((kind) => hotspotArrays(ends.filter((e) => e.kind === kind))),
    }), (out) => ({
      from: [ends.length, 'line ends'],
      to: [LINE_KINDS.reduce((n, kind) => n + out[kind].lat.length, 0), 'spots'],
    }))
    const hotspotsText = JSON.stringify(hotspots)
    await writeFile(HOTSPOTS_OUT, hotspotsText)
    const hotKb = (hotspotsText.length / 1024).toFixed(0)
    say(
      `hotspots: ${lines.length} lines -> ` +
        `${LINE_KINDS.map((k) => `${hotspots[k].lat.length} ${k}`).join(', ')} spots ` +
        `@${HOTSPOT_RADIUS}m (${hotKb} KB)`,
    )
  }

  /**
   * Assembles and writes every output file from what has been searched so far.
   *
   * Called after each region that produced something new, not only at the end, so a chunk is
   * visible in the viewer the moment it finishes rather than after the run it happens to be part
   * of. A statewide pass is hours of downloading; waiting for all of it to see any of it is the
   * difference between watching progress and watching a log.
   *
   * Cheap enough to do repeatedly: the whole set is ~480 ms to serialise and write at present, and
   * dedup and hotspot clustering are both under a tenth of a second. Against a chunk that takes
   * minutes to fetch, it does not register.
   *
   * `final` decides whether the work is charged to the run report. Only the last call is, because
   * `stage` accumulates by label and timing the same dedup fifty times would make it the largest
   * row in the table while telling you nothing. The console lines are the last call's too.
   */
  /**
   * One pass over the pooled results: overlapping AOIs find the same line twice, and refinement can
   * walk two neighbours onto the same optimum. Nothing is capped after that -- every distinct line
   * found is kept. This is the dataset, and the spot layer is clustered from exactly it.
   */
  const pooled = async (timed: typeof stage) =>
    (
      await timed('pooled dedup', () => dedupe(refinedAll, p.dedupRadius), (out) => ({
        from: [refinedAll.length, 'pooled'],
        to: [out.length, 'distinct'],
      }))
    ).map(locate)

  const emit = async (final: boolean) => {
    const timed: typeof stage = final
      ? stage
      : async (_label, run) => run()
    const say = (line: string) => {
      if (final) console.log(line)
    }
    const deduped = await pooled(timed)
    // evaluateLine already drops the profile unless it is wanted, so there is nothing left to strip.
    const finalCandidates = deduped
    const meanGain = totals.refinedCount ? totals.refineGain / totals.refinedCount : 0
    say(
      `\npooled ${refinedAll.length} from ${areas.length} region(s) -> ` +
        `${finalCandidates.length} distinct`,
    )

    // Split rather than labelled: the list a line is in is its kind, so the word does not have to be
    // repeated on every line. `kind` is dropped here for the same reason and put back on load.
    const lines = byKind<Candidate[]>(() => [])
    for (const c of finalCandidates) lines[c.kind].push(shipped(c) as Candidate)
    say(
      `  ${LINE_KINDS.map((k) => `${lines[k].length} ${k}`).join(', ')}`,
    )

    const dataset: Dataset = {
      meta: {
        generatedAt: new Date().toISOString(),
        regions,
        params: p,
        urbanAreas: URBAN_AREAS,
        sources: [
          {
            name: 'DGM 1 m (LiDAR terrain model)',
            url: 'https://data.geobasis-bb.de/geobasis/daten/dgm/tif/',
            attribution: 'GeoBasis-DE/LGB, dl-de/by-2.0',
            note: '1 m grid, DHHN2016 heights, bare earth',
          },
          {
            name: 'bDOM 0.2 m (photogrammetric surface model)',
            url: 'https://data.geobasis-bb.de/geobasis/daten/bdom/tif/',
            attribution: 'GeoBasis-DE/LGB, dl-de/by-2.0',
            note: 'includes vegetation and structures; different survey epoch than the DGM',
          },
          {
            name: 'LoD1 city model (3d_gebaeude)',
            url: 'https://data.geobasis-bb.de/geobasis/daten/3d_gebaeude/lod1_gml/',
            attribution: 'GeoBasis-DE/LGB, dl-de/by-2.0',
            note: 'extruded footprints with one roof height each; merged into the ground so a roof is both an anchor and an obstacle. Brandenburg only, so no buildings in Berlin',
          },
          {
            name: 'OpenStreetMap roads, railways and water',
            url: 'https://download.geofabrik.de/europe/germany-latest.osm.pbf',
            attribution: 'OpenStreetMap contributors, ODbL',
            note: 'extracted by `npm run osm` into 8 km blocks for all of Germany, served to the browser out of R2; sets the clearance a line owes over traffic, and the lesser one owed over water',
          },
        ],
        stats: {
          anchorsScanned: totals.anchorsScanned,
          anchorsKept: totals.anchorsKept,
          pairsInRange: totals.pairsInRange,
          pairsSectorPassed: totals.pairsSectorPassed,
          pairsLevelEnough: totals.pairsLevelEnough,
          pairsFeasible: totals.pairsFeasible,
          candidatesAfterDedup: totals.candidatesAfterDedup,
          refinedCount: totals.refinedCount,
          refineMeanGain: Math.round(meanGain * 100) / 100,
          runtimeMs: Date.now() - started,
        },
        lineCounts: Object.fromEntries(
          LINE_KINDS.map((k) => [k, lines[k].length]),
        ) as ByKind<number>,
        // Rounded up, with a floor, so a slider always has somewhere to travel -- a dataset of one
        // 60 m line would otherwise hand the length filter a track with no length.
        ranges: {
          score: ceilOver(finalCandidates, (c) => c.score, 1),
          length: ceilOver(finalCandidates, (c) => c.length, 100),
          exposure: ceilOver(finalCandidates, (c) => c.exposure, 10),
        },
      },
      lines,
    }

    await mkdir(new URL('../web/public/', import.meta.url).pathname, { recursive: true })
    // Two files, because the panel built out of the metadata should not wait on three megabytes of
    // lines to become usable. See the header of shared/types.ts.
    const metaText = JSON.stringify(dataset.meta)
    const datasetText = JSON.stringify({ lines: dataset.lines })
    await writeFile(META_OUT, metaText)
    await writeFile(OUT, datasetText)

    await emitHotspots(finalCandidates, timed, say)
    say(
      `\ndone in ${((Date.now() - started) / 1000).toFixed(1)}s -> ` +
        `candidates.json (${(datasetText.length / 1024).toFixed(0)} KB), ` +
        `meta.json (${(metaText.length / 1024).toFixed(0)} KB)`,
    )
    return finalCandidates
  }


  /**
   * Everything that needs no work first, everything that does after it.
   *
   * Because the output files are now written after each region that produced something, the order
   * decides what a half-finished run is serving. Left in list order, a run whose new chunks happen
   * to come first publishes a dataset holding only those -- the caches are all still on disk, but
   * the map shows a fraction of them until the loop reaches the rest, which on a statewide pass is
   * hours of looking at a hole. Folding the cached regions in first means the first write is
   * already complete and every later one only adds to it.
   *
   * The classification reads each cache and drops it again rather than holding them all: the loop
   * below reads them properly, and a statewide run's worth of parsed regions at once is not
   * something to keep in memory for the sake of one boolean.
   *
   * Safe to reorder. Pooled dedup sorts by score with a canonical tie-break, and the hotspot grid
   * merges by cell, so neither depends on the order regions arrive in.
   */
  const cached = new Set<string>()
  for (const area of areas) {
    const hit = await readRegion(area.id)
    if (!hit) continue
    cached.add(area.id)
    vintage.set(area.id, hit.generatedAt)
  }
  const needsWork = (a: WorkArea) => !cached.has(a.id) || wanted(a)
  /**
   * Kept regions first, then the work in vintage order, oldest first.
   *
   * The first half is so the first write is a complete dataset -- see above. The second is for
   * `--before`, where the whole point is that the regions are not equally out of date: doing the
   * oldest first means an interrupted run has fixed the ground that had drifted furthest rather
   * than whichever chunks happened to sit early in the lattice.
   */
  const ordered = [...areas].sort(
    (a, b) =>
      Number(needsWork(a)) - Number(needsWork(b)) ||
      (vintage.get(a.id) ?? '').localeCompare(vintage.get(b.id) ?? ''),
  )
  if (asked.before) {
    const due = areas.filter(stale)
    const oldest = due.reduce((o, a) => ((vintage.get(a.id) ?? '') < o ? vintage.get(a.id)! : o), 'z')
    console.log(
      `\n${due.length} of ${areas.length} region(s) predate ${asked.before.slice(0, 16)}Z ` +
        `and will be rebuilt, oldest first` +
        (due.length ? ` -- from ${oldest.slice(0, 16)}Z` : ''),
    )
  }

  let reused = 0
  for (const [index, area] of ordered.entries()) {
    const label = `region ${index + 1}/${areas.length}`
    const hit = await readRegion<AreaResult>(area.id)
    // Kept unless this run was told to rebuild it. A region with no cache is searched whatever the
    // selection says, since a dataset with a hole in it is worse than one that took longer.
    const serve = hit && !wanted(area)
    if (!hit && asked.hotspotsOnly) {
      throw new Error(`--hotspots searches nothing and ${area.id} has no cache to read`)
    }
    let found: AreaResult
    let vintage = new Date().toISOString()
    if (serve) {
      reused++
      vintage = hit.generatedAt
      console.log(
        `\n=== ${label} (kept from ${hit.generatedAt.slice(0, 10)}) ===\n` +
          `  ${hit.value.region.anchorsKept} anchors, ${hit.value.find.pairsFeasible} feasible, ` +
          `${hit.value.candidates.length} distinct`,
      )
      found = hit.value
    } else {
      console.log(`\n=== ${label} ===`)
      found = await searchArea(area, p, label)
      const bytes = await writeRegion(area.id, p, found)
      console.log(`  cached as ${area.id}.json (${(bytes / 1e6).toFixed(1)} MB)`)
    }
    found.region.generatedAt = vintage
    found.region.id = area.id
    found.region.owns25833 = area.owns ?? null

    const { region } = found
    regions.push(region)
    // Kept even when only the spot layer is being rebuilt: the layer is made of these.
    for (const c of found.candidates) refinedAll.push(c)
    totals.anchorsScanned += region.anchorsScanned
    totals.anchorsKept += region.anchorsKept
    totals.pairsInRange += found.find.pairsInRange
    totals.pairsSectorPassed += found.find.pairsSectorPassed
    totals.pairsLevelEnough += found.find.pairsLevelEnough
    totals.pairsFeasible += found.find.pairsFeasible
    totals.candidatesAfterDedup += found.find.candidatesAfterDedup
    totals.refinedCount += found.improved
    totals.refineGain += found.totalGain

    // Written now rather than only at the end, so this region is on the map as soon as it is done.
    // Only when something was actually searched: a run over cached regions would otherwise rewrite
    // the same files once per region for no change at all.
    if (!serve) await emit(false)
  }
  if (reused) {
    // Said plainly every time, because nothing else will say it: results are kept until asked to
    // go, so a run that changed the search and forgot `--all` gets yesterday's answer in silence.
    const oldest = regions.reduce((a, r) => (r.generatedAt < a ? r.generatedAt : a), 'z')
    console.log(
      `\n${reused} of ${areas.length} region(s) kept as they were, oldest ${oldest.slice(0, 10)}. ` +
        `Re-run with --all to rebuild them.`,
    )
  }

  if (asked.hotspotsOnly) {
    await emitHotspots(await pooled(stage), stage, console.log)
    renderReport((Date.now() - started) / 1000)
    return
  }

  const finalCandidates = await emit(true)
  renderReport((Date.now() - started) / 1000)

  if (finalCandidates.length) {
    console.log('\ntop 10:')
    console.log('  score  len    exposure  clear  offlevel  canopyMin  blocked  kind')
    for (const c of finalCandidates.slice(0, 10)) {
      console.log(
        `  ${c.score.toFixed(1).padStart(5)}  ${c.length.toFixed(0).padStart(4)}m  ` +
          `${c.exposure.toFixed(1).padStart(7)}m  ${c.clearanceMin.toFixed(1).padStart(5)}m  ` +
          `${c.offLevel.toFixed(1).padStart(7)}m  ${c.canopyClearanceMin.toFixed(1).padStart(8)}m  ` +
          `${(c.canopyBlockedFraction * 100).toFixed(0).padStart(6)}%  ${c.kind}`,
      )
    }
  }
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
