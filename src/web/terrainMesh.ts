import type { Pos } from '../shared/grid.js'
import type { CellReader } from './cellSurface.js'
import { crossings, intervals, type Seg } from './segments.js'

/**
 * A square of ground, turned into something three.js can draw.
 *
 * Deliberately knows nothing about three.js: it reads the samplers the rest of the app already
 * fills and produces plain typed arrays. That keeps the whole of the geometry -- which is the part
 * that can be wrong in ways nobody notices -- testable without a WebGL context, and keeps three out
 * of every module that merely wants to describe a patch of hillside.
 *
 * Coordinates come out local to the patch centre and in three.js's convention: X east, Y up,
 * Z south. Local because a UTM easting is six digits and float32 has seven, so a mesh built in
 * absolute coordinates would quantise to about a decimetre and shimmer as the camera moves.
 */

export const COVER = { ground: 0, canopy: 1, building: 2, water: 3 } as const
export type CoverClass = (typeof COVER)[keyof typeof COVER]

/**
 * What a patch needs to know about the world. NaN height means the survey has not covered it.
 *
 * The two height readers must sample the same way as each other. What decides canopy is the
 * difference between them, so a bilinear reading of one against a nearest reading of the other
 * finds vegetation on every cliff -- the two samplings of one field disagree by metres where the
 * field is steep, and nothing here can tell that apart from a stand of trees.
 */
export interface Readers {
  /** Bare earth, with nothing standing on it. */
  ground(e: number, n: number): number
  /** What is actually there -- canopy, roofs, or the ground where neither. */
  surface(e: number, n: number): number
  building(e: number, n: number): boolean
  water(e: number, n: number): boolean
}

export interface Patch {
  /** Vertices per side. */
  side: number
  /** Metres between vertices. */
  step: number
  centre: Pos
  /** The visible skin: canopy and roofs where they stand, bare earth where they do not. */
  height: Float32Array
  /** Bare earth under it, so the two can be told apart. */
  ground: Float32Array
  cover: Uint8Array
  /** 1 where the height is a stand-in for one still on its way, see `fillGaps`. */
  guessed: Uint8Array | null
  /** Range of the measured heights, for framing a camera on them. */
  low: number
  high: number
  /** Fraction of the patch the survey actually covered. */
  measured: number
}

/**
 * Reads a square patch centred on `centre`, `2 * halfSide` metres across.
 *
 * Anything the survey has not delivered comes back NaN and stays NaN: a hole in the mesh is the
 * honest picture, where a plausible height invented to fill it would be a hillside that is not
 * there. `measured` says how much of the square is real, so the caller can say so.
 */
export function samplePatch(centre: Pos, halfSide: number, side: number, read: Readers): Patch {
  const step = (2 * halfSide) / (side - 1)
  const height = new Float32Array(side * side)
  const ground = new Float32Array(side * side)
  const cover = new Uint8Array(side * side)
  let low = Infinity
  let high = -Infinity
  let seen = 0

  for (let row = 0; row < side; row++) {
    // Row 0 is the north edge, so it walks south -- the order the vertices are wanted in below.
    const n = centre.n + halfSide - row * step
    for (let col = 0; col < side; col++) {
      const e = centre.e - halfSide + col * step
      const i = row * side + col
      const bare = read.ground(e, n)
      const skin = read.surface(e, n)
      // The surface model can read below bare earth by a few centimetres where the two surveys
      // disagree; the skin is whichever is higher, so a roof is never buried in its own hillside.
      const top = Number.isNaN(skin) ? bare : Number.isNaN(bare) ? skin : Math.max(bare, skin)
      height[i] = top
      ground[i] = bare
      cover[i] = classOf(e, n, bare, top, read)
      if (!Number.isNaN(top)) {
        seen++
        if (top < low) low = top
        if (top > high) high = top
      }
    }
  }
  return {
    side,
    step,
    centre,
    height,
    ground,
    cover,
    guessed: null,
    low: seen ? low : 0,
    high: seen ? high : 0,
    measured: seen / (side * side),
  }
}

/** Puts a stand-in wherever the patch has no height yet, and marks it as one. */
export function fillGaps(patch: Patch, guess: (e: number, n: number) => number): void {
  const { side, step, centre, height, ground } = patch
  const half = ((side - 1) * step) / 2
  const guessed = new Uint8Array(side * side)
  let [low, high] = patch.measured ? [patch.low, patch.high] : [Infinity, -Infinity]
  for (let i = 0; i < guessed.length; i++) {
    if (!Number.isNaN(ground[i]!)) continue
    const h = guess(centre.e - half + (i % side) * step, centre.n + half - Math.floor(i / side) * step)
    if (Number.isNaN(h)) continue
    height[i] = ground[i] = h
    guessed[i] = 1
    low = Math.min(low, h)
    high = Math.max(high, h)
  }
  Object.assign(patch, { guessed, low: Number.isFinite(low) ? low : 0, high: Number.isFinite(high) ? high : 0 })
}

/**
 * What the ground is like over a circle of a patch: how level, how high, and what is on it.
 *
 * Measured over the surface a thing would actually *stand* on, which is the same surface `meshOf`
 * draws as solid -- bare earth, or the roof where there is a building, because a roof is a floor.
 * Reading bare earth here instead put a van at street level inside a building's footprint, under a
 * roof drawn ten metres above it, where nothing could be seen of it at all.
 *
 * `relief` is the spread of that surface within `radius`, so smaller is flatter, and around the edge
 * of a building it is correctly enormous. `top` is the highest of it, which is where something
 * standing there has to stand -- the middle would bury it on the high side. `canopy` and `building`
 * are the fractions of the circle under trees and over a roof.
 *
 * NaN throughout where the survey has not covered enough of the circle to say, and "not enough" is
 * deliberately most of it: a couple of measured cells in a hole would report a suspiciously flat and
 * suspiciously clear spot.
 */
export function groundAround(
  patch: Patch,
  x: number,
  z: number,
  radius: number,
): { relief: number; top: number; canopy: number; building: number } {
  const { side, step, ground, height, cover } = patch
  const half = ((side - 1) * step) / 2
  // At least a cell and a half, or a patch coarser than the radius samples one cell and reports
  // every spot as perfectly flat -- which is what the rough patch of a 300 m line did.
  const reach = Math.max(1, Math.ceil(Math.max(radius, step * 1.5) / step))
  const span = Math.max(radius, step * 1.5)
  const col0 = Math.round((x + half) / step)
  const row0 = Math.round((z + half) / step)
  let low = Infinity
  let high = -Infinity
  let seen = 0
  let asked = 0
  let wooded = 0
  let roofed = 0
  for (let row = row0 - reach; row <= row0 + reach; row++) {
    for (let col = col0 - reach; col <= col0 + reach; col++) {
      if (Math.hypot(col - col0, row - row0) * step > span) continue
      asked++
      if (row < 0 || col < 0 || row >= side || col >= side) continue
      const i = row * side + col
      const roof = cover[i] === COVER.building
      const v = roof ? height[i]! : ground[i]!
      if (Number.isNaN(v)) continue
      seen++
      if (cover[i] === COVER.canopy) wooded++
      if (roof) roofed++
      if (v < low) low = v
      if (v > high) high = v
    }
  }
  if (!asked || seen < asked * 0.75) {
    return { relief: NaN, top: NaN, canopy: NaN, building: NaN }
  }
  return { relief: high - low, top: high, canopy: wooded / seen, building: roofed / seen }
}

/**
 * How high to stand something whose footprint reaches `radius` from a point.
 *
 * The highest of the drawn solid surface under that footprint, so nothing is buried to the axles on
 * the high side -- and *only* under that footprint, which is the whole difference between this and
 * `groundAround`. That one deliberately widens its circle so the spread it measures means something
 * on a coarse patch; taking the maximum over a widened circle stood a van on the highest ground
 * within twelve metres of itself, which on any slope is a van floating in the air.
 *
 * The centre cell always counts, so a footprint smaller than one cell reads the ground it is on
 * rather than nothing at all.
 */
export function standingHeight(patch: Patch, x: number, z: number, radius: number): number {
  const { side, step, ground, height, cover } = patch
  const half = ((side - 1) * step) / 2
  const reach = Math.floor(radius / step)
  const col0 = Math.round((x + half) / step)
  const row0 = Math.round((z + half) / step)
  let top = NaN
  for (let row = row0 - reach; row <= row0 + reach; row++) {
    for (let col = col0 - reach; col <= col0 + reach; col++) {
      if (row < 0 || col < 0 || row >= side || col >= side) continue
      if (Math.hypot(col - col0, row - row0) * step > radius && (col !== col0 || row !== row0)) {
        continue
      }
      const i = row * side + col
      const v = cover[i] === COVER.building ? height[i]! : ground[i]!
      if (Number.isNaN(v)) continue
      if (Number.isNaN(top) || v > top) top = v
    }
  }
  return top
}

/**
 * The cover classes again, over a patch already read.
 *
 * Land cover can arrive after the ground does, when the view opens on blocks not yet fetched. Re-reading the heights to colour a lake in would mean sampling a
 * quarter of a million points twice; this walks the same grid and asks only the two questions that
 * have changed their answer.
 */
export function coverOf(patch: Patch, read: Pick<Readers, 'building' | 'water'>): Uint8Array {
  const { side, step, centre, height, ground } = patch
  const half = ((side - 1) * step) / 2
  const cover = new Uint8Array(side * side)
  for (let row = 0; row < side; row++) {
    const n = centre.n + half - row * step
    for (let col = 0; col < side; col++) {
      const i = row * side + col
      cover[i] = classOf(centre.e - half + col * step, n, ground[i]!, height[i]!, {
        ...read,
        ground: () => NaN,
        surface: () => NaN,
      })
    }
  }
  return cover
}

/** How tall something has to stand above bare earth before it is vegetation rather than noise. */
const CANOPY_FROM = 2

function classOf(e: number, n: number, bare: number, top: number, read: Readers): CoverClass {
  if (read.building(e, n)) return COVER.building
  if (read.water(e, n)) return COVER.water
  if (!Number.isNaN(bare) && !Number.isNaN(top) && top - bare >= CANOPY_FROM) return COVER.canopy
  return COVER.ground
}

/** The palette, matching the profile chart's so the two views name the same things the same way. */
export const COVER_RGB: Record<CoverClass, [number, number, number]> = {
  [COVER.ground]: [0.42, 0.35, 0.28],
  [COVER.canopy]: [0.25, 0.49, 0.25],
  [COVER.building]: [0.60, 0.64, 0.72],
  [COVER.water]: [0.18, 0.43, 0.62],
}

export interface MeshData {
  /** Three floats a vertex: east, up, south, local to the patch centre. */
  positions: Float32Array
  colors: Float32Array
  indices: Uint32Array
}

/**
 * Two triangles per cell, minus every cell that touches ground nobody measured.
 *
 * Dropping the quad rather than the vertex, because a quad needs all four of its corners: a mesh
 * that interpolated across a missing one would draw a slope between a real height and a made-up
 * one, which is the one thing a picture of terrain must not do.
 *
 * Heights come out relative to `datum`, which the caller sets to the lowest point in the patch.
 * A metre above sea level is a hundred metres of nothing under the ground before the ground starts,
 * and the view exaggerates heights -- so absolute heights would send the whole landscape climbing
 * away from the camera every time the factor changed. Measured from its own floor, the ground stays
 * where it is and only its relief grows, which is what the factor is for.
 */
/** The palette applied to a set of classes, which is the only thing a late lake changes. */
export function colorsOf(cover: Uint8Array): Float32Array {
  const colors = new Float32Array(cover.length * 3)
  for (let i = 0; i < cover.length; i++) {
    const rgb = COVER_RGB[cover[i] as CoverClass]
    colors[i * 3] = rgb[0]
    colors[i * 3 + 1] = rgb[1]
    colors[i * 3 + 2] = rgb[2]
  }
  return colors
}

/**
 * Which of the two surfaces a mesh is of.
 *
 * `solid` is what a line has to clear and an anchor can stand on: bare earth, and the roof where
 * there is a building, because a roof is a floor. `canopy` is the skin over the vegetation, drawn
 * as a separate translucent sheet so the ground beneath it stays visible -- a wood is a thing you
 * can see the shape of the hill through, and a single opaque surface at treetop height is not.
 * `sketch` is the cells standing on a guessed height, which the other layers leave out.
 */
export type MeshLayer = 'solid' | 'earth' | 'canopy' | 'sketch'

/**
 * The height a layer draws at vertex `i`. `earth` is bare earth everywhere, buildings included:
 * what is under the roofs once `buildingMesh` draws them as solids of their own.
 */
const heightOf = (patch: Patch, layer: MeshLayer, i: number) =>
  layer === 'canopy' || ((layer === 'solid' || layer === 'sketch') && patch.cover[i] === COVER.building) ? patch.height[i]! : patch.ground[i]!

/**
 * The line from (x0, z0) to (x1, z1), between `from` and `to` of the way along, laid onto the
 * coarse mesh as meshOf draws it.
 *
 * Exact: a piece wherever the line crosses a grid line or a triangle's diagonal, each on one
 * triangle's plane. `'solid'` is the ground and the roofs; `'canopy'` is only the sheet over the
 * trees, with nothing where there is no sheet. Undrawn cells are left out.
 */
export function drape(
  patch: Patch, layer: MeshLayer, x0: number, z0: number, x1: number, z1: number, from = 0, to = 1,
): Seg[] {
  const half = ((patch.side - 1) * patch.step) / 2
  const u = (t: number) => (x0 + (x1 - x0) * t + half) / patch.step
  const v = (t: number) => (z0 + (z1 - z0) * t + half) / patch.step
  const cuts: number[] = []
  crossings(u(0), u(1), cuts)
  crossings(v(0), v(1), cuts)
  crossings(u(0) + v(0), u(1) + v(1), cuts)

  const out: Seg[] = []
  for (const [ta, tb] of intervals(cuts, from, to)) {
    const mid = (ta + tb) / 2
    const col = Math.floor(u(mid))
    const row = Math.floor(v(mid))
    const quad = quadAt(patch, layer, col, row)
    if (!quad) continue
    const at = (t: number) => onQuad(quad, u(t) - col, v(t) - row, u(mid) - col + v(mid) - row <= 1)
    out.push({ ta, tb, ya: at(ta), yb: at(tb) })
  }
  return out
}

/**
 * The corner heights of one quad as meshOf draws it, or null where it draws none: off the patch,
 * unmeasured, or -- for the canopy -- not canopy at all four corners.
 */
function quadAt(patch: Patch, layer: MeshLayer, col: number, row: number): Quad | null {
  const { side, cover } = patch
  if (col < 0 || row < 0 || col + 1 >= side || row + 1 >= side) return null
  const a = row * side + col
  const corners = [a, a + 1, a + side, a + side + 1]
  if (layer === 'canopy' && !corners.every((i) => cover[i] === COVER.canopy)) return null
  const quad = corners.map((i) => heightOf(patch, layer, i)) as Quad
  return Number.isNaN(quad[0] + quad[1] + quad[2] + quad[3]) ? null : quad
}

type Quad = [number, number, number, number]

/** A point on a quad, split along b-c as meshOf's indices are. */
function onQuad([ha, hb, hc, hd]: Quad, du: number, dv: number, lower: boolean): number {
  return lower
    ? ha + (hb - ha) * du + (hc - ha) * dv
    : hd + (hc - hd) * (1 - du) + (hb - hd) * (1 - dv)
}

export function meshOf(patch: Patch, datum = 0, layer: MeshLayer = 'solid'): MeshData {
  const { side, step, cover, guessed } = patch
  if (layer === 'sketch' && !guessed) return EMPTY_MESH
  const half = ((side - 1) * step) / 2
  const positions = new Float32Array(side * side * 3)
  // Under the canopy the solid ground is brown, not green: the green has moved to its own sheet.
  // Under a building drawn on its own it is brown too, for the same reason.
  const colors = colorsOf(
    layer === 'canopy'
      ? cover
      : Uint8Array.from(cover, (k) =>
          k === COVER.canopy || (layer === 'earth' && k === COVER.building) ? COVER.ground : k,
        ),
  )

  const heights = new Float32Array(side * side)
  for (let row = 0; row < side; row++) {
    for (let col = 0; col < side; col++) {
      const i = row * side + col
      // A building is solid to its roof; everything else stands on the earth it is measured from.
      const h = heightOf(patch, layer, i)
      heights[i] = h
      positions[i * 3] = col * step - half
      positions[i * 3 + 1] = Number.isNaN(h) ? 0 : h - datum
      positions[i * 3 + 2] = row * step - half
    }
  }

  const room = new Uint32Array((side - 1) * (side - 1) * 6)
  let used = 0
  const drawn = new Uint8Array((side - 1) * (side - 1))
  for (let row = 0; row + 1 < side; row++) {
    for (let col = 0; col + 1 < side; col++) {
      const a = row * side + col
      const b = a + 1
      const c = a + side
      const d = c + 1
      if (Number.isNaN(heights[a]! + heights[b]! + heights[c]! + heights[d]!)) continue
      const sketched = !!guessed && !!(guessed[a]! | guessed[b]! | guessed[c]! | guessed[d]!)
      if (sketched !== (layer === 'sketch')) continue
      // The canopy sheet covers only cells that are all four of them canopy. A quad with one foot
      // on open ground would slope from the treetops down to the field beside them, which is a
      // hillside that is not there. Where it stops instead, `skirt` closes it with a vertical wall.
      if (
        layer === 'canopy' &&
        (cover[a] !== COVER.canopy || cover[b] !== COVER.canopy || cover[c] !== COVER.canopy || cover[d] !== COVER.canopy)
      ) continue
      drawn[row * (side - 1) + col] = 1
      room[used++] = a
      room[used++] = c
      room[used++] = b
      room[used++] = b
      room[used++] = c
      room[used++] = d
    }
  }
  const indices = room.slice(0, used)
  const mesh = { positions, colors, indices }
  if (layer === 'solid') return closeCuts(patch, mesh, datum)
  if (layer !== 'canopy') return mesh
  return skirt(patch, positions, colors, indices, drawn, datum)
}

const withMore = (indices: Uint32Array, more: number[]) => {
  const out = new Uint32Array(indices.length + more.length)
  out.set(indices)
  out.set(more, indices.length)
  return out
}

/** The colour of a building's section where the edge of the model cuts through it. */
export const CUT_RGB: [number, number, number] = [0.72, 0.34, 0.3]

/**
 * Closes a building the edge of the model cuts through, with a wall down to the earth.
 *
 * The solid is a sheet, so a building standing across the patch's edge ends in a roof with nothing
 * under it, and a camera looking along the edge sees straight into it. The wall is its own colour
 * rather than the building's, because it is not a facade: it is where the model stops, and the
 * building goes on past it.
 */
function closeCuts(patch: Patch, mesh: MeshData, datum: number): MeshData {
  const { side, height, ground, cover } = patch
  const p = mesh.positions
  const added: number[] = []
  const walls: number[] = []
  const top = (i: number) => (cover[i] === COVER.building ? height[i]! : ground[i]!)
  const last = side - 1
  // Each edge of the patch, as the index of the vertex at position k along it, and which way is out.
  const edges: [(k: number) => number, [number, number]][] = [
    [(k) => k, [0, -1]],
    [(k) => last * side + k, [0, 1]],
    [(k) => k * side, [-1, 0]],
    [(k) => k * side + last, [1, 0]],
  ]
  for (const [index, [outX, outZ]] of edges) {
    for (let k = 0; k < last; k++) {
      const u = index(k)
      const v = index(k + 1)
      if (cover[u] !== COVER.building && cover[v] !== COVER.building) continue
      if (Number.isNaN(top(u) + top(v) + ground[u]! + ground[v]!)) continue
      const base = p.length / 3 + added.length / 3
      for (const [i, y] of [[u, top(u)], [v, top(v)], [u, ground[u]!], [v, ground[v]!]] as const) {
        added.push(p[i * 3]!, y - datum, p[i * 3 + 2]!)
      }
      // Wound so the face looks outwards: u to v runs along the edge, and the wall hangs below it.
      const alongX = p[v * 3]! - p[u * 3]!
      const alongZ = p[v * 3 + 2]! - p[u * 3 + 2]!
      const outwards = alongX * outZ - alongZ * outX > 0
      walls.push(
        ...(outwards
          ? [base, base + 2, base + 1, base + 1, base + 2, base + 3]
          : [base, base + 1, base + 2, base + 1, base + 3, base + 2]),
      )
    }
  }
  if (!added.length) return mesh
  const positions = new Float32Array(p.length + added.length)
  positions.set(p)
  positions.set(added, p.length)
  const colors = new Float32Array(positions.length)
  colors.set(mesh.colors)
  for (let i = p.length; i < positions.length; i += 3) colors.set(CUT_RGB, i)
  return { positions, colors, indices: withMore(mesh.indices, walls) }
}

/**
 * Closes the open edges of the canopy sheet with a wall down to the earth under them.
 *
 * The sheet is a skin at treetop height with nothing beneath it, so a camera low enough to see its
 * underside sees straight in -- and does so most where it matters, at the edge of the model and
 * wherever a stand of tall trees simply stops. Thirty metres of canopy ending in mid-air reads as a
 * hole in the world rather than as the edge of a wood.
 *
 * Down to bare earth rather than to some clearance above it, because anything short of the ground
 * leaves a gap that a low enough camera finds, and the number would have to be guessed. It is also
 * what a wood looks like from outside: a wall of foliage, not a canopy on stilts.
 *
 * Vertical, and that is the point. The wall drops from a vertex of the sheet to the same easting
 * and northing on the ground, so it says the trees stop *here* -- where a sloped quad would have
 * claimed they thin out gradually into the field, which is the thing the sheet is careful not to
 * say. Bare earth is known wherever canopy is, since a cell is only canopy when both were measured.
 */
function skirt(
  patch: Patch,
  sheet: Float32Array,
  sheetColors: Float32Array,
  indices: Uint32Array,
  drawn: Uint8Array,
  datum: number,
): MeshData {
  const { side, ground } = patch
  const feet: number[] = []
  const footColors: number[] = []
  const walls: number[] = []
  const below = new Map<number, number>()
  const green = COVER_RGB[COVER.canopy]

  /** The same point again, on the ground. One per sheet vertex however many walls meet there. */
  const under = (i: number): number => {
    const had = below.get(i)
    if (had !== undefined) return had
    const at = side * side + feet.length / 3
    feet.push(sheet[i * 3]!, ground[i]! - datum, sheet[i * 3 + 2]!)
    footColors.push(green[0], green[1], green[2])
    below.set(i, at)
    return at
  }

  const covered = (row: number, col: number) =>
    row >= 0 && col >= 0 && row + 1 < side && col + 1 < side && drawn[row * (side - 1) + col]
  const wall = (u: number, v: number) => walls.push(u, under(u), v, v, under(u), under(v))

  for (let row = 0; row + 1 < side; row++) {
    for (let col = 0; col + 1 < side; col++) {
      if (!drawn[row * (side - 1) + col]) continue
      const a = row * side + col
      if (!covered(row - 1, col)) wall(a, a + 1)
      if (!covered(row + 1, col)) wall(a + side, a + side + 1)
      if (!covered(row, col - 1)) wall(a, a + side)
      if (!covered(row, col + 1)) wall(a + 1, a + side + 1)
    }
  }

  const positions = new Float32Array(sheet.length + feet.length)
  positions.set(sheet)
  positions.set(feet, sheet.length)
  const colors = new Float32Array(sheetColors.length + footColors.length)
  colors.set(sheetColors)
  colors.set(footColors, sheetColors.length)
  return { positions, colors, indices: withMore(indices, walls) }
}

/** Stands in for a surface that is not there, so a mesh always exists and is simply empty. */
export const EMPTY_MESH: MeshData = {
  positions: new Float32Array(0),
  colors: new Float32Array(0),
  indices: new Uint32Array(0),
}

/** A square of the patch's own lattice, in vertex columns and rows, drawn at the survey's 1 m. */
export interface FineSquare {
  c0: number
  r0: number
  c1: number
  r1: number
}

/** The lattice square holding `reach` metres round a point, grown out to the coarse grid's lines. */
export function fineSquareAround(patch: Patch, e: number, n: number, reach: number): FineSquare {
  const { west, north } = originOf(patch)
  const last = patch.side - 1
  const clamp = (k: number) => Math.min(last, Math.max(0, k))
  return {
    c0: clamp(Math.floor((e - reach - west) / patch.step)),
    c1: clamp(Math.ceil((e + reach - west) / patch.step)),
    r0: clamp(Math.floor((north - n - reach) / patch.step)),
    r1: clamp(Math.ceil((north - n + reach) / patch.step)),
  }
}

/** The squares round each point, in the patch's lattice, merged where they meet. */
export function fineSquaresAround(patch: Patch, points: Pos[], reach: number): FineSquare[] {
  return merged(points.map((p) => fineSquareAround(patch, p.e, p.n, reach)))
}

/** A square's extent in metres: west, south, east and north. */
export function extentOf(patch: Patch, { c0, r0, c1, r1 }: FineSquare): [number, number, number, number] {
  const { west, north } = originOf(patch)
  return [west + c0 * patch.step, north - r1 * patch.step, west + c1 * patch.step, north - r0 * patch.step]
}

/**
 * The vertices a side and the half-width for a square read at whole metres a vertex, as few as fit
 * in `most`: a whole number of metres apart, so every vertex is a cell centre when the square's
 * centre is one -- which is what lets `withFineGround` drop the survey's own cells into it.
 */
export function latticeOf(halfSide: number, most: number): { side: number; halfSide: number } {
  const step = Math.max(1, Math.ceil((2 * halfSide) / (most - 1)))
  // An even number of steps, so the centre is a vertex and the square stays on cell centres.
  const steps = 2 * Math.ceil(halfSide / step)
  return { side: steps + 1, halfSide: (steps * step) / 2 }
}

/** Where vertex (0, 0) of a patch stands, in metres east and north. */
const originOf = ({ centre, side, step }: Patch) => {
  const half = ((side - 1) * step) / 2
  return { west: centre.e - half, north: centre.n + half }
}

/**
 * The ground as `meshOf` draws it, with the survey's own cells in place of the coarse grid inside
 * each square: one mesh, so there is no seam to stitch.
 *
 * The patch's vertices have to stand on cell centres a whole number of metres apart, which is how
 * `latticeOf` lays them out. A square's edge then runs along a coarse grid line, every coarse
 * vertex on it is one of the square's own, and the coarse quads beside it are fanned onto the cells
 * between -- so the two resolutions share every vertex where they meet. Inside, each cell is split
 * as cellSurface.ts splits it, so the ground drawn round an anchor is the one its height comes from.
 * `at` and `coverAt` read a cell; overlapping squares are drawn as the one square holding both.
 */
export function withFineGround(
  patch: Patch,
  mesh: MeshData,
  wanted: FineSquare[],
  at: CellReader,
  coverAt: (ci: number, cj: number) => CoverClass,
  datum: number,
): MeshData {
  const { side, step } = patch
  const { west, north } = originOf(patch)
  const half = ((side - 1) * step) / 2
  const squares = merged(wanted)

  const cells = squares.reduce((sum, { c0, r0, c1, r1 }) => sum + ((c1 - c0) * step + 1) * ((r1 - r0) * step + 1), 0)
  const positions = new Float32Array(mesh.positions.length + cells * 3)
  positions.set(mesh.positions)
  const covers = new Uint8Array(cells)
  const firstCell = mesh.positions.length / 3
  let id = firstCell
  const missing = new Set<number>()
  const fineIds = squares.map(({ c0, r0, c1, r1 }) => {
    const w = (c1 - c0) * step + 1
    const h = (r1 - r0) * step + 1
    const ids = new Int32Array(w * h)
    for (let v = 0; v < h; v++) {
      for (let u = 0; u < w; u++) {
        const e = west + c0 * step + u
        const n = north - r0 * step - v
        const [ci, cj] = [Math.floor(e), Math.floor(n)]
        const height = at(ci, cj)
        if (Number.isNaN(height)) missing.add(id)
        positions[id * 3] = c0 * step + u - half
        positions[id * 3 + 1] = Number.isNaN(height) ? 0 : height - datum
        positions[id * 3 + 2] = r0 * step + v - half
        covers[id - firstCell] = coverAt(ci, cj)
        ids[v * w + u] = id++
      }
    }
    return { ids, w }
  })

  const squareOn = (c: number, r: number) =>
    squares.findIndex((q) => c >= q.c0 && c <= q.c1 && r >= q.r0 && r <= q.r1)
  /** The vertex drawn at a lattice point: a square's own where one holds it, else the coarse one. */
  const idAt = (c: number, r: number) => {
    const k = squareOn(c, r)
    if (k < 0) return r * side + c
    const q = squares[k]!
    return fineIds[k]!.ids[(r - q.r0) * step * fineIds[k]!.w + (c - q.c0) * step]!
  }

  const indices: number[] = []
  const turn = (a: number, b: number, c: number) =>
    (positions[b * 3 + 2]! - positions[a * 3 + 2]!) * (positions[c * 3]! - positions[a * 3]!) -
    (positions[b * 3]! - positions[a * 3]!) * (positions[c * 3 + 2]! - positions[a * 3 + 2]!)
  const triangle = (a: number, b: number, c: number) => {
    if (missing.has(a) || missing.has(b) || missing.has(c)) return
    const cross = turn(a, b, c)
    // Facing up, as meshOf's own triangles do.
    if (cross > 0) indices.push(a, b, c)
    else if (cross < 0) indices.push(a, c, b)
  }

  const fanned = new Set<number>()
  const quad = new Array<number>(3)
  const untouched = new Uint32Array(mesh.indices.length)
  let kept = 0
  for (let t = 0; t < mesh.indices.length; t += 3) {
    const a = mesh.indices[t]!
    const b = mesh.indices[t + 1]!
    const c = mesh.indices[t + 2]!
    const col = Math.min(a % side, b % side, c % side)
    const row = Math.floor(Math.min(a, b, c) / side)
    const wall = a >= side * side || b >= side * side || c >= side * side
    if (wall || !squares.some((q) => col + 1 >= q.c0 && col <= q.c1 && row + 1 >= q.r0 && row <= q.r1)) {
      untouched[kept++] = a
      untouched[kept++] = b
      untouched[kept++] = c
      continue
    }
    const tri = [a, b, c]
    if (squares.some((q) => col >= q.c0 && col < q.c1 && row >= q.r0 && row < q.r1)) continue
    const corners: [number, number][] = [[col, row], [col + 1, row], [col + 1, row + 1], [col, row + 1]]
    const onEdge = corners.map(([c, r]) => squareOn(c, r))
    const touches = onEdge.some((k, i) => k >= 0 && k === onEdge[(i + 1) % 4])
    if (!touches) {
      quad.splice(0, 3, ...tri.map((v) => idAt(v % side, Math.floor(v / side))))
      triangle(quad[0]!, quad[1]!, quad[2]!)
      continue
    }
    if (fanned.has(row * side + col)) continue
    fanned.add(row * side + col)
    // Round the quad, with every cell centre along the side it shares with a square.
    const ring: number[] = []
    corners.forEach(([c, r], i) => {
      ring.push(idAt(c, r))
      const [nc, nr] = corners[(i + 1) % 4]!
      if (onEdge[i]! < 0 || onEdge[i] !== onEdge[(i + 1) % 4]) return
      const k = onEdge[i]!
      const q = squares[k]!
      const { ids, w } = fineIds[k]!
      for (let m = 1; m < step; m++) {
        const u = (c - q.c0) * step + ((nc - c) * m)
        const v = (r - q.r0) * step + ((nr - r) * m)
        ring.push(ids[v * w + u]!)
      }
    })
    // Clip corners off one by one, first those beside a cell centre mid-side: that centre becomes a
    // corner itself, so the ring never ends up flat and every centre stays a vertex.
    while (ring.length > 3) {
      const at = (i: number) => ring[(i + ring.length) % ring.length]!
      const corner = (i: number) => turn(at(i - 1), at(i), at(i + 1)) !== 0
      const i = Math.max(0, ring.findIndex((_, i) => corner(i) && (!corner(i - 1) || !corner(i + 1))))
      triangle(at(i - 1), at(i), at(i + 1))
      ring.splice(i, 1)
    }
    triangle(ring[0]!, ring[1]!, ring[2]!)
  }

  squares.forEach((_, k) => {
    const { ids, w } = fineIds[k]!
    const h = ids.length / w
    for (let v = 0; v + 1 < h; v++) {
      for (let u = 0; u + 1 < w; u++) {
        const [nw, ne, sw, se] = [ids[v * w + u]!, ids[v * w + u + 1]!, ids[(v + 1) * w + u]!, ids[(v + 1) * w + u + 1]!]
        triangle(sw, se, nw)
        triangle(se, ne, nw)
      }
    }
  })

  const colors = new Float32Array(positions.length)
  colors.set(mesh.colors)
  colors.set(colorsOf(covers), mesh.colors.length)
  return { positions, colors, indices: withMore(untouched.subarray(0, kept), indices) }
}

/** The same normals as three's `computeVertexNormals`, in a fraction of its time. */
export function normalsOf({ positions: p, indices }: MeshData): Float32Array {
  const out = new Float32Array(p.length)
  for (let t = 0; t < indices.length; t += 3) {
    const a = indices[t]! * 3
    const b = indices[t + 1]! * 3
    const c = indices[t + 2]! * 3
    const ux = p[c]! - p[b]!
    const uy = p[c + 1]! - p[b + 1]!
    const uz = p[c + 2]! - p[b + 2]!
    const vx = p[a]! - p[b]!
    const vy = p[a + 1]! - p[b + 1]!
    const vz = p[a + 2]! - p[b + 2]!
    const nx = uy * vz - uz * vy
    const ny = uz * vx - ux * vz
    const nz = ux * vy - uy * vx
    for (const i of [a, b, c]) {
      out[i] = out[i]! + nx
      out[i + 1] = out[i + 1]! + ny
      out[i + 2] = out[i + 2]! + nz
    }
  }
  for (let i = 0; i < out.length; i += 3) {
    const length = Math.hypot(out[i]!, out[i + 1]!, out[i + 2]!) || 1
    out[i] = out[i]! / length
    out[i + 1] = out[i + 1]! / length
    out[i + 2] = out[i + 2]! / length
  }
  return out
}

/** Squares that overlap or touch, drawn as the one square holding them all. */
function merged(squares: FineSquare[]): FineSquare[] {
  const out = squares.map((q) => ({ ...q }))
  for (let i = 0; i < out.length; i++) {
    for (let j = i + 1; j < out.length; j++) {
      const [p, q] = [out[i]!, out[j]!]
      if (p.c0 > q.c1 || q.c0 > p.c1 || p.r0 > q.r1 || q.r0 > p.r1) continue
      out[i] = { c0: Math.min(p.c0, q.c0), r0: Math.min(p.r0, q.r0), c1: Math.max(p.c1, q.c1), r1: Math.max(p.r1, q.r1) }
      out.splice(j, 1)
      return merged(out)
    }
  }
  return out
}
