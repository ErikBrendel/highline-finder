import { mkdir, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { blockKeysFor } from '../shared/osmBlocks.js'
import {
  BUILDING_BLOCK, BuildingBlock, isBuilding, taggedHeight, withCourtyards, type Footprint,
} from '../shared/osmBuildings.js'
import { MEMBER_WAY, readNodes, readWaysAndRelations } from './osmPbf.js'
import { ensureExtract } from './extract.js'
import { IdList, gridProjector, indexOf, stitch } from './osmGeometry.js'

/**
 * Builds the building outlines the planner stands roofs on where it has no official city model.
 *
 * `npm run osm:buildings`, then `npm run osm:upload`. Same extract and same three passes as
 * `npm run osm`; a tool of its own because there are ten times as many buildings as roads, so they
 * are held in flat arrays and written out block by block rather than as objects. Name another
 * extract to try it on something small: `npm run osm:buildings -- brandenburg`.
 */

const OUT = new URL('../../data/osm-buildings/', import.meta.url).pathname
const UNKNOWN = -1
/** Taken off every northing, so that a float32 holds what is left to a few centimetres. */
const NORTH = 5_650_000

async function main(): Promise<void> {
  const started = Date.now()
  const lap = () => `${((Date.now() - started) / 1000).toFixed(0)} s`
  const area = process.argv[2] ?? 'germany'
  const pbf = await ensureExtract(area)

  console.log('[1/3] relations, then ways')
  const relations: { outer: number[]; inner: number[]; height: number | null }[] = []
  /** Ways that are part of a relation, which is what knows about the courtyards. */
  const memberRefs = new Map<number, number[]>()
  readWaysAndRelations(pbf, () => {}, (rel) => {
    if (rel.tags.type !== 'multipolygon' || !isBuilding(rel.tags)) return
    const ways = rel.members.filter((m) => m.type === MEMBER_WAY)
    const inner = ways.filter((m) => m.role === 'inner').map((m) => m.ref)
    const outer = ways.filter((m) => m.role !== 'inner').map((m) => m.ref)
    relations.push({ outer, inner, height: taggedHeight(rel.tags) })
    for (const id of [...outer, ...inner]) memberRefs.set(id, [])
  })
  const refs = new IdList()
  const ends = new IdList()
  const heights = new IdList()
  readWaysAndRelations(
    pbf,
    (w) => {
      if (memberRefs.has(w.id)) memberRefs.set(w.id, w.refs)
      else if (isBuilding(w.tags) && w.refs.length >= 4) {
        for (const ref of w.refs) refs.push(ref)
        ends.push(refs.length)
        heights.push(taggedHeight(w.tags) ?? UNKNOWN)
      }
    },
    () => {},
  )
  console.log(`  ${ends.length.toLocaleString()} ways, ${relations.length.toLocaleString()} relations, ${lap()}`)

  console.log('[2/3] nodes')
  const own = refs.length
  for (const list of memberRefs.values()) for (const ref of list) refs.push(ref)
  const wanted = refs.sortedUnique()
  const pos = new Float32Array(wanted.length * 2).fill(NaN)
  const project = gridProjector()
  let cursor = 0
  let last = -Infinity
  readNodes(pbf, (id, lat, lon) => {
    if (id <= last) throw new Error(`nodes not sorted by id at ${id}`)
    last = id
    while (cursor < wanted.length && wanted[cursor]! < id) cursor++
    if (wanted[cursor] !== id) return
    const [e, n] = project(lat, lon)
    pos[cursor * 2] = e
    pos[cursor * 2 + 1] = n - NORTH
  })
  console.log(`  ${wanted.length.toLocaleString()} positions, ${lap()}`)

  console.log('[3/3] blocks')
  const blocks = new Map<string, BuildingBlock>()
  let written = 0
  let tall = 0
  const add = (f: Footprint) => {
    let [minE, minN, maxE, maxN] = [Infinity, Infinity, -Infinity, -Infinity]
    for (let i = 0; i < f.ring.length; i += 2) {
      minE = Math.min(minE, f.ring[i]!)
      maxE = Math.max(maxE, f.ring[i]!)
      minN = Math.min(minN, f.ring[i + 1]!)
      maxN = Math.max(maxN, f.ring[i + 1]!)
    }
    for (const key of blockKeysFor(minE, minN, maxE, maxN, BUILDING_BLOCK)) {
      let block = blocks.get(key)
      if (!block) blocks.set(key, (block = new BuildingBlock(key)))
      block.add(f)
    }
    written++
    if (f.height !== null) tall++
  }
  /** Null where a node is missing, which is a building cut by the extract's edge. */
  const geometry = (count: number, refAt: (i: number) => number): number[] | null => {
    const pts: number[] = []
    for (let i = 0; i < count; i++) {
      const at = indexOf(wanted, refAt(i))
      if (at < 0 || Number.isNaN(pos[at * 2]!)) return null
      pts.push(pos[at * 2]!, pos[at * 2 + 1]! + NORTH)
    }
    return pts
  }

  let incomplete = 0
  for (let i = 0, from = 0; i < ends.length; from = ends.at(i++)) {
    const ring = geometry(ends.at(i) - from, (k) => refs.at(from + k))
    const height = heights.at(i)
    if (ring) add({ ring, height: height === UNKNOWN ? null : height })
    else incomplete++
  }
  if (own !== (ends.length ? ends.at(ends.length - 1) : 0)) throw new Error('way ends do not match their nodes')

  let unclosed = 0
  const rings = (ids: number[]): number[][] => {
    const parts = ids
      .map((id) => memberRefs.get(id)!)
      .map((list) => geometry(list.length, (k) => list[k]!))
      .filter((g): g is number[] => !!g?.length)
    const { rings, dropped } = stitch(parts)
    unclosed += dropped
    return rings
  }
  for (const { outer, inner, height } of relations) {
    const [first, ...others] = rings(outer)
    if (!first) continue
    // Even-odd over all of them at once, so it does not matter which outline a courtyard is in.
    add({ ring: withCourtyards(first, [...others, ...rings(inner)]), height })
  }

  const generated = new Date().toISOString()
  const version = generated.slice(0, 16).replace(/[-:]/g, '').replace('T', '-')
  await rm(OUT, { recursive: true, force: true })
  await mkdir(join(OUT, version), { recursive: true })
  let bytes = 0
  let largest = 0
  for (const [key, block] of blocks) {
    const packed = block.pack()
    bytes += packed.length
    largest = Math.max(largest, packed.length)
    await writeFile(join(OUT, version, `${key}.bin`), packed)
  }
  await writeFile(
    join(OUT, 'index.json'),
    JSON.stringify({ block: BUILDING_BLOCK, source: `geofabrik ${area}`, generated, version, blocks: [...blocks.keys()].sort() }),
  )
  console.log(
    `  ${written.toLocaleString()} buildings (${((100 * tall) / written).toFixed(0)} % with a height), ` +
      `${blocks.size.toLocaleString()} blocks, ${(bytes / 1048576).toFixed(0)} MB, largest ${(largest / 1024).toFixed(0)} KB`,
  )
  console.log(`  ${incomplete} cut by the extract's edge, ${unclosed} outlines would not close, ${lap()}`)
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
