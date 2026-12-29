import { fillPolygon } from '../shared/grid.js'
import { BLOCK, blockKey, blockKeysFor, blockOrigin, isRoadKind, keyParts, type OsmFeature } from '../shared/osmBlocks.js'

/**
 * The sea, which OpenStreetMap maps only as a coastline: ways with land on their left and water on
 * their right. Each block's sea is what lies to the right of the coast running through it, and a
 * block without any coast is all sea or all land, like the neighbour it touches.
 */

/** The extract stops at the border, and the coast on the far side of a river mouth goes on over there. */
const WIDEST_GAP = 10_000

/** Mudflats have marked paths across them, a few to a block. */
const PATHS_AT_SEA = 20

const distance = (a: number[], b: number[]) => Math.hypot(a.at(-2)! - b[0]!, a.at(-1)! - b[1]!)

/** Joins coastlines end to start, never turning one around, the closest first. */
export function joinCoast(ways: number[][]): number[][] {
  const chains = new Set<number[]>()
  const byStart = new Map(ways.map((w) => [`${w[0]},${w[1]}`, w]))
  const ends = new Set(ways.map((w) => `${w.at(-2)},${w.at(-1)}`))
  const follow = (first: number[]) => {
    const chain: number[] = []
    for (let way: number[] | undefined = first; way; ) {
      byStart.delete(`${way[0]},${way[1]}`)
      for (let i = chain.length ? 2 : 0; i < way.length; i++) chain.push(way[i]!)
      way = byStart.get(`${way.at(-2)},${way.at(-1)}`)
    }
    chains.add(chain)
  }
  for (const w of ways) if (!ends.has(`${w[0]},${w[1]}`)) follow(w)
  for (const w of byStart.values()) follow(w)

  const open = [...chains].filter((c) => distance(c, c) > 0)
  const gaps = open
    .flatMap((from) => open.map((to) => ({ from, to, gap: distance(from, to) })))
    .filter(({ from, to, gap }) => from !== to && gap < WIDEST_GAP)
    .sort((a, b) => a.gap - b.gap)
  const next = new Map<number[], number[]>()
  const taken = new Set<number[]>()
  for (const { from, to } of gaps) {
    if (next.has(from) || taken.has(to)) continue
    next.set(from, to)
    taken.add(to)
  }
  for (const first of open) {
    if (taken.has(first)) continue
    const parts = [first]
    for (let to = next.get(first); to; to = next.get(to)) parts.push(to)
    for (const part of parts) chains.delete(part)
    chains.add(parts.flat())
  }
  return [...chains]
}

/** The stretches of a line inside a block. One that starts and ends in there comes back whole. */
function stretchesIn(line: number[], e: number, n: number): number[][] {
  const out: number[][] = []
  let open: number[] | null = null
  for (let i = 0; i + 3 < line.length; i += 2) {
    const [ae, an, be, bn] = [line[i]!, line[i + 1]!, line[i + 2]!, line[i + 3]!]
    let from = 0
    let to = 1
    for (const [at, step, low] of [[ae, be - ae, e], [an, bn - an, n]] as const) {
      if (step === 0) {
        if (at < low || at > low + BLOCK) to = -1
        continue
      }
      const a = (low - at) / step
      const b = (low + BLOCK - at) / step
      from = Math.max(from, Math.min(a, b))
      to = Math.min(to, Math.max(a, b))
    }
    if (from >= to) {
      open = null
      continue
    }
    if (!open || from > 0) out.push((open = [ae + from * (be - ae), an + from * (bn - an)]))
    // Exactly the point it is, so that a ring ends where it began.
    if (to === 1) open.push(be, bn)
    else open.push(ae + to * (be - ae), an + to * (bn - an))
    if (to < 1) open = null
  }
  const [first, last] = [out[0], out.at(-1)]
  const isCutAtItsSeam = first && last && first !== last && distance(line, line) === 0 && distance(last, first) === 0
  if (isCutAtItsSeam) out.splice(0, 1, [...out.pop()!, ...first.slice(2)])
  return out
}

/** How far around the block, clockwise from its south-west corner, the edge nearest a point is. */
function aroundAt(pe: number, pn: number, e: number, n: number): number {
  const [x, y] = [pe - e, pn - n]
  const sides = [
    [x, y],
    [BLOCK - y, BLOCK + x],
    [BLOCK - x, 3 * BLOCK - y],
    [y, 4 * BLOCK - x],
  ] as const
  return sides.reduce((best, side) => (side[0] < best[0] ? side : best))[1]
}

const cornersOf = (e: number, n: number) => [[e, n], [e, n + BLOCK], [e + BLOCK, n + BLOCK], [e + BLOCK, n]] as const

/**
 * Several outlines as one ring, there and back along the same edge between them. Filled by the
 * even-odd rule the two passes cancel out, and an island comes out as a hole.
 *
 * Not as `island` features, which would also take the lakes on an island out of the water.
 */
function asOneRing(rings: number[][]): number[] {
  const [e, n] = rings[0]!
  return rings.flatMap((ring) => [...ring, ring[0]!, ring[1]!, e!, n!])
}

/** The sea in a block the coast runs through, or null where it only passes nearby. */
function seaIn(key: string, coast: number[][]): number[] | null {
  const { e, n } = blockOrigin(key)
  const corners = cornersOf(e, n)
  const stretches = coast.flatMap((line) => stretchesIn(line, e, n))
  if (!stretches.length) return null
  const islands = stretches.filter((s) => distance(s, s) === 0)
  const shores = stretches
    .filter((s) => distance(s, s) > 0)
    .map((pts) => ({
      pts,
      from: aroundAt(pts[0]!, pts[1]!, e, n),
      to: aroundAt(pts.at(-2)!, pts.at(-1)!, e, n),
    }))
  if (!shores.length) return asOneRing([corners.flat(), ...islands])

  const outlines: number[][] = []
  const left = new Set(shores)
  for (const first of shores) {
    if (!left.has(first)) continue
    const outline: number[] = []
    for (let shore = first; left.delete(shore); ) {
      for (const v of shore.pts) outline.push(v)
      const ahead = (at: number) => (at - shore.to + 4 * BLOCK) % (4 * BLOCK)
      const next = shores.reduce((best, s) => (ahead(s.from) < ahead(best.from) ? s : best))
      const passed = corners
        .map((corner, i) => ({ corner, at: ahead(i * BLOCK) }))
        .filter(({ at }) => at < ahead(next.from))
        .sort((a, b) => a.at - b.at)
      for (const { corner } of passed) outline.push(...corner)
      shore = next
    }
    outlines.push(outline)
  }
  return asOneRing([...outlines, ...islands])
}

function isInside(ring: number[], e: number, n: number): boolean {
  let inside = false
  fillPolygon(ring, { w: 1, h: 1, e0: e - 0.5, n1: n + 0.5, res: 1 }, () => (inside = true))
  return inside
}

/** Puts the sea into the blocks there are and the ones next to them, and returns how many it reached. */
export function addSea(blocks: Map<string, OsmFeature[]>, ways: number[][], nextId: () => number): number {
  const coastIn = new Map<string, Set<number[]>>()
  for (const line of joinCoast(ways)) {
    for (let i = 0; i + 3 < line.length; i += 2) {
      const [ae, an, be, bn] = [line[i]!, line[i + 1]!, line[i + 2]!, line[i + 3]!]
      for (const key of blockKeysFor(Math.min(ae, be), Math.min(an, bn), Math.max(ae, be), Math.max(an, bn))) {
        if (!coastIn.has(key)) coastIn.set(key, new Set())
        coastIn.get(key)!.add(line)
      }
    }
  }

  const sea = new Map<string, number[]>()
  for (const [key, coast] of coastIn) {
    const ring = seaIn(key, [...coast])
    if (ring) sea.set(key, ring)
  }
  const coastal = [...sea]
  const isCoastal = new Set(sea.keys())

  const besides = (key: string, reach: number[][]) => {
    const [x, y] = keyParts(key)
    return reach.map(([dx, dy]) => `${x + dx!}-${y + dy!}`)
  }
  const near = new Set([...blocks.keys(), ...isCoastal].flatMap((key) => besides(key, AROUND)))
  const roadsIn = (key: string) =>
    (blocks.get(key) ?? []).filter(
      (f) => isRoadKind(f.kind) && f.pts.some((_, i) => i % 2 === 0 && blockKey(f.pts[i]!, f.pts[i + 1]!) === key),
    ).length
  /**
   * Blocks without a coast: land where there are roads, sea past a coast's open side, and the rest,
   * which is empty ground beyond the border or open water, like whichever of the two is nearer.
   */
  const land = new Set([...blocks.keys()].filter((key) => !isCoastal.has(key) && roadsIn(key) > PATHS_AT_SEA))
  const queue = [...land].flatMap((key) => besides(key, SIDES).map((next) => ({ key: next, isSea: false })))
  for (const [key, ring] of coastal) {
    const { e, n } = blockOrigin(key)
    const [half, edge] = [BLOCK / 2, BLOCK / 2 - 0.5]
    besides(key, SIDES).forEach((next, i) => {
      const [dx, dy] = SIDES[i]!
      if (isInside(ring, e + half + dx! * edge, n + half + dy! * edge)) queue.push({ key: next, isSea: true })
    })
  }
  for (const { key, isSea } of queue) {
    if (!near.has(key) || sea.has(key) || land.has(key)) continue
    const { e, n } = blockOrigin(key)
    if (isSea) sea.set(key, cornersOf(e, n).flat())
    else land.add(key)
    for (const next of besides(key, SIDES)) queue.push({ key: next, isSea })
  }

  for (const [key, pts] of sea) {
    const feature: OsmFeature = { id: nextId(), kind: 'water', name: 'sea', half: 0, bridge: false, pts }
    const held = blocks.get(key)
    if (held) held.push(feature)
    else blocks.set(key, [feature])
  }
  return sea.size
}

const SIDES = [[-1, 0], [0, 1], [1, 0], [0, -1]]
const AROUND = [-1, 0, 1].flatMap((x) => [-1, 0, 1].map((y) => [x, y]))
