/**
 * The fixed grid the search is cut into.
 *
 * Pinned to EPSG:25833 in multiples of 8 km, so a chunk is exactly 8x8 of the 1 km tiles the
 * terrain and the canopy are loaded in, and the grid does not move when the area searched changes.
 *
 * A chunk *loads* one tile more in every direction than it owns:
 *
 *   - North, east and west for the 500 m a partner anchor can sit away. The pair search enumerates
 *     each pair from its southern anchor, so a partner is always north or due east -- but a partner
 *     to the north may be anywhere in easting, so west is needed too.
 *   - South because the chunk's own southernmost anchors probe 40 m out (`nearProbeLength`) and
 *     test their drop 25 m out (`dropSearchRadius`).
 *
 * One kilometre covers all of those with room to spare, including the 3 m refinement can move an
 * anchor after the ground is fixed. That is 100 tiles loaded for 64 owned, 1.56x, and it is the
 * price of not having to talk to the neighbours.
 *
 * Ownership is enforced in `terrainPairs`: every pair belongs to the chunk holding its first anchor,
 * so neighbours agree about a line crossing between them without either knowing the other exists.
 * See PairSearchRange.
 */

/** A rectangle in EPSG:25833. */
export interface Box {
  minE: number
  minN: number
  maxE: number
  maxN: number
}

/**
 * Whether a point is in a box, with the upper edges excluded, which is what dividing ground between
 * boxes needs: a point on the seam of two closed boxes would be owned twice, and the line through it
 * reported twice. Adjacent half-open boxes tile the plane exactly once.
 */
export function owns(box: Box, e: number, n: number): boolean {
  return e >= box.minE && e < box.maxE && n >= box.minN && n < box.maxN
}

/** Source tiles to a chunk side. */
export const CHUNK_TILES = 8
export const CHUNK_M = CHUNK_TILES * 1000
/** Metres loaded beyond the owned square, in every direction. */
const HALO_M = 1000

export interface ChunkId {
  /** Lattice indices, so the chunk covers E [e*CHUNK_M, (e+1)*CHUNK_M). */
  e: number
  n: number
}

export const chunkName = (c: ChunkId): string => `${c.e}_${c.n}`

export function chunkAt(e: number, n: number): ChunkId {
  return { e: Math.floor(e / CHUNK_M), n: Math.floor(n / CHUNK_M) }
}

/**
 * The chunk a line belongs to: the one its southern end is in, which is the rule the pair search
 * goes by, so every search files the same line under the same chunk.
 */
export function chunkOf({ a, b }: Record<'a' | 'b', { e: number; n: number }>): string {
  const first = a.n < b.n || (a.n === b.n && a.e <= b.e) ? a : b
  return chunkName(chunkAt(first.e, first.n))
}

/** Parses `52_729`, or throws -- a mistyped chunk should stop the run, not search nowhere. */
export function parseChunk(name: string): ChunkId {
  const m = /^(-?\d+)_(-?\d+)$/.exec(name.trim())
  if (!m) throw new Error(`not a chunk name: "${name}" (expected something like 52_729)`)
  return { e: Number(m[1]), n: Number(m[2]) }
}

/** The ground this chunk is answerable for. */
export function chunkBounds(c: ChunkId): Box {
  return {
    minE: c.e * CHUNK_M,
    minN: c.n * CHUNK_M,
    maxE: (c.e + 1) * CHUNK_M,
    maxN: (c.n + 1) * CHUNK_M,
  }
}

/** The ground a chunk's search reads. Anchors are looked for on all of it, see PairSearchRange. */
export function loadedBounds(c: ChunkId): Box {
  const { minE, minN, maxE, maxN } = chunkBounds(c)
  return { minE: minE - HALO_M, minN: minN - HALO_M, maxE: maxE + HALO_M, maxN: maxN + HALO_M }
}

/** Every chunk whose owned square meets `box`. */
export function chunksOver(box: Box): ChunkId[] {
  const out: ChunkId[] = []
  for (let e = Math.floor(box.minE / CHUNK_M); e <= Math.floor(box.maxE / CHUNK_M); e++) {
    for (let n = Math.floor(box.minN / CHUNK_M); n <= Math.floor(box.maxN / CHUNK_M); n++) {
      out.push({ e, n })
    }
  }
  return out
}
