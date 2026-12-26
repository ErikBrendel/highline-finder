import { gunzipSync, gzipSync } from 'fflate'
import { ByteReader, Writer, keyParts } from './osmBlocks.js'

/**
 * Building outlines from OpenStreetMap, for the ground no city model of ours covers.
 *
 * Kept apart from the road and water blocks because there are far more of them: the same 8 km block
 * would be several times the size over a city, and the pipeline, which reads those blocks, has
 * Brandenburg's official city model instead. Four kilometres keeps a city block to a few hundred
 * kilobytes.
 *
 * Coordinates are decimetres of EPSG:25833, each point stored as its difference from the one before
 * it, across buildings as well as along them.
 */

const MAGIC = 0x31424c48 // "HLB1"
export const BUILDING_BLOCK = 4000
const UNITS_PER_M = 10

export interface Footprint {
  /**
   * Flat `[e, n, ...]`. A courtyard is part of the same ring, joined to the outline by an edge run
   * out and back, which an even-odd fill does not see.
   */
  ring: number[]
  /** Metres above the ground as OpenStreetMap has them, or null where nobody wrote any down. */
  height: number | null
}

/** One block being written. Streamed, because all of Germany's outlines at once do not fit. */
export class BuildingBlock {
  private readonly out = new Writer(1024)
  private e: number
  private n: number

  constructor(key: string) {
    const [bx, by] = keyParts(key)
    this.e = bx * BUILDING_BLOCK * UNITS_PER_M
    this.n = by * BUILDING_BLOCK * UNITS_PER_M
    this.out.varint(MAGIC)
  }

  add({ ring, height }: Footprint): void {
    // Shifted by one, so that nought can mean unknown.
    this.out.varint(height === null ? 0 : Math.round(height * UNITS_PER_M) + 1)
    this.out.varint(ring.length / 2)
    for (let i = 0; i < ring.length; i += 2) {
      const e = Math.round(ring[i]! * UNITS_PER_M)
      const n = Math.round(ring[i + 1]! * UNITS_PER_M)
      this.out.signed(e - this.e)
      this.out.signed(n - this.n)
      this.e = e
      this.n = n
    }
  }

  pack(): Uint8Array {
    return gzipSync(this.out.done())
  }
}

export function decodeBuildings(key: string, bytes: Uint8Array): Footprint[] {
  const r = new ByteReader(gunzipSync(bytes))
  if (r.varint() !== MAGIC) throw new Error(`not a building block: ${key}`)
  const [bx, by] = keyParts(key)
  let e = bx * BUILDING_BLOCK * UNITS_PER_M
  let n = by * BUILDING_BLOCK * UNITS_PER_M
  const out: Footprint[] = []
  while (!r.done) {
    const height = r.varint()
    const points = r.varint()
    const ring: number[] = []
    for (let i = 0; i < points; i++) {
      e += r.signed()
      n += r.signed()
      ring.push(e / UNITS_PER_M, n / UNITS_PER_M)
    }
    out.push({ ring, height: height === 0 ? null : (height - 1) / UNITS_PER_M })
  }
  return out
}

/** One even-odd ring from an outline and the courtyards in it. */
export function withCourtyards(outline: number[], courtyards: number[][]): number[] {
  const [e, n] = [outline[0]!, outline[1]!]
  return courtyards.reduce((ring, hole) => ring.concat(hole, e, n), outline)
}

const NOT_STANDING = new Set(['no', 'proposed', 'planned', 'construction', 'demolished', 'razed', 'collapsed'])

export function isBuilding(tags: Record<string, string>): boolean {
  if (!tags.building || NOT_STANDING.has(tags.building)) return false
  return tags.location !== 'underground' && !(Number(tags.layer) < 0)
}

const STOREY = 3

/**
 * How tall a building is by its tags: `height` where it is given, else its storeys.
 *
 * A storey count leaves out the roof unless somebody counted the storeys in it, and a line that
 * clears the eaves has not cleared the ridge, so a roof nobody counted is taken as one more storey.
 */
export function taggedHeight(tags: Record<string, string>): number | null {
  const height = /^(\d+(?:[.,]\d+)?)\s*m?$/.exec(tags.height?.trim() ?? '')
  if (height) {
    const metres = Number(height[1]!.replace(',', '.'))
    return metres > 0 && metres < 500 ? metres : null
  }
  const storeys = Number(tags['building:levels'])
  if (!(storeys > 0 && storeys < 100)) return null
  const inRoof = Number(tags['roof:levels'] ?? 1)
  return (storeys + (inRoof >= 0 && inRoof < 10 ? inRoof : 1)) * STOREY
}
