import type { GeoTIFFImage } from 'geotiff'
import { Grid } from '../shared/grid.js'
import { blitGeoTiff } from '../shared/geotiff.js'
import { latticeProjector, toGrid, type GridName } from '../shared/geo.js'
import { fetchCached, readCached, writeCached } from './tileCache.js'
import { reachable } from './hosts.js'
import { RangedFile } from './rangedFile.js'
import { ServerError } from './servers.js'

/**
 * The two shapes a survey publishes a height model in: a coverage service asked for one window at a
 * time, and files on a square lattice. Every source in sources.ts is one or two of these.
 */
export interface Layer {
  /** Writes what it holds of a window into `into`. False where it holds none of it. */
  fill(e0: number, n0: number, size: number, into: Grid): Promise<boolean>
}

/** Whether a failed fetch says "there is no such thing" rather than that something broke. */
export const isAbsent = (e: unknown): boolean =>
  e instanceof ServerError && e.status !== null && e.status >= 400 && e.status < 410

/** {@link fetchCached}, with null for a file that does not exist. */
export const fetchIfThere = (url: string, outside?: number): Promise<ArrayBuffer | null> =>
  fetchCached(url).catch((e: unknown) => {
    if (isAbsent(e) || (e instanceof ServerError && e.status === outside)) return null
    throw e
  })

/** Tried again where the connection dropped, as it does on a train. A server's own "no" stands. */
export async function persistently<T>(job: () => Promise<T>, pauses = [1000, 4000]): Promise<T> {
  try {
    return await job()
  } catch (e) {
    const [pause, ...later] = pauses
    const final = e instanceof ServerError ? e.status !== null : /^Error: /.test(String(e))
    if (!pause || final) throw e
    await new Promise((resolve) => setTimeout(resolve, pause))
    return persistently(job, later)
  }
}

/** Where each point of a window falls in another grid, sampled coarsely -- see `latticeProjector`. */
const projector = (grid: GridName, e0: number, n0: number, size: number) =>
  latticeProjector((e, n) => toGrid(grid, e, n), e0, n0, size)

/**
 * The box of another grid to ask for, to be sure of covering the window once it is carried back.
 *
 * A square in one grid is a turned quadrilateral in the next, so its corners are not the
 * corners of the box that holds it. All four are projected and padded, and the padding is generous
 * because asking for a few metres too much costs nothing and asking for too little leaves a strip
 * of the window unmeasured.
 */
function boxIn(grid: GridName, e0: number, n0: number, size: number): Box {
  const to = projector(grid, e0, n0, size)
  const xs: number[] = []
  const ys: number[] = []
  for (const e of [e0, e0 + size]) {
    for (const n of [n0, n0 + size]) {
      const [x, y] = to(e, n)
      xs.push(x)
      ys.push(y)
    }
  }
  const pad = 8
  return [Math.min(...xs) - pad, Math.min(...ys) - pad, Math.max(...xs) + pad, Math.max(...ys) + pad]
}

/* ------------------------------------------------------------------------------ coverage services */

/** West, south, east, north, in whole metres. */
type Box = [number, number, number, number]

interface WindowSpec {
  grid: GridName
  /** The GeoTIFF of a box, a metre a pixel. */
  url(box: Box): string
  /** The error status it answers with outside its ground, where that is not a 4xx. */
  outside?: number
}

interface WcsSpec extends Omit<WindowSpec, 'url'> {
  /** Full URL of the service, up to but not including the query string. */
  url: string
  coverage: string
  /** What the service calls east and north. */
  axes?: [string, string]
}

/**
 * A service asked one window at a time.
 *
 * Besides the projection, services differ in the envelope: some return the raster alone and some
 * wrap it in a `multipart/related` message beside a GML description of it, which is why the reply is
 * cut at the TIFF header rather than trusted to be one.
 */
export function windowLayer({ grid, url, outside }: WindowSpec): Layer {
  return {
    async fill(e0, n0, size, into) {
      const project = grid === 'utm33' ? undefined : projector(grid, e0, n0, size)
      const box: Box = project ? boxIn(grid, e0, n0, size) : [e0, n0, e0 + size, n0 + size]
      const request = reachable(url(box.map(Math.round) as Box))
      const bytes = await persistently(() => fetchIfThere(request, outside))
      const tiff = bytes && tiffIn(bytes)
      if (!tiff) return false
      try {
        await blitGeoTiff(tiff, into, project)
      } catch (e) {
        // Not the raster it promised, which the next source is a better answer to than an error
        // about DataView offsets.
        console.warn(`[highline] unreadable coverage from ${request}:`, e)
        return false
      }
      // Several of these services answer nought for ground outside their state, without marking it.
      return keepOnly(into, (v) => v !== 0)
    },
  }
}

/** A WCS 2.0 coverage. */
export const wcsLayer = ({ url, coverage, axes: [east, north] = ['x', 'y'], ...rest }: WcsSpec): Layer =>
  windowLayer({
    ...rest,
    url: ([minE, minN, maxE, maxN]) =>
      `${url}?SERVICE=WCS&VERSION=2.0.1&REQUEST=GetCoverage&COVERAGEID=${coverage}&FORMAT=image/tiff` +
      `&SUBSET=${east}(${minE},${maxE})&SUBSET=${north}(${minN},${maxN})`,
  })

/** Blanks every cell that fails the test, and says whether any height is left. */
function keepOnly(grid: Grid, real: (v: number) => boolean): boolean {
  let any = false
  for (let i = 0; i < grid.data.length; i++) {
    if (real(grid.data[i]!)) any ||= !Number.isNaN(grid.data[i]!)
    else grid.data[i] = NaN
  }
  return any
}

/**
 * The raster inside whatever the server wrapped it in, or null where it sent something else: an
 * exception report is a service saying it does not hold this ground.
 */
function tiffIn(bytes: ArrayBuffer): ArrayBuffer | null {
  const view = new Uint8Array(bytes)
  // Recognised before anything is decoded, because an exception report can hold the header's bytes.
  if (/ExceptionReport|ServiceException/.test(new TextDecoder().decode(view.subarray(0, 2048)))) return null
  for (let i = 0; i + 3 < Math.min(view.length, 1 << 16); i++) {
    const le = view[i] === 0x49 && view[i + 1] === 0x49 && view[i + 2] === 0x2a && view[i + 3] === 0
    const be = view[i] === 0x4d && view[i + 1] === 0x4d && view[i + 2] === 0 && view[i + 3] === 0x2a
    if (le || be) return i === 0 ? bytes : bytes.slice(i)
  }
  return null
}

/* ------------------------------------------------------------------------------ files on a lattice */

interface TileSpec {
  /** Unlike any other layer's: decoded tiles are kept under it. */
  name: string
  grid: GridName
  /** Metres along a tile's side. */
  side: number
  /** A corner of the lattice, where it is not a multiple of the side. */
  origin?: [number, number]
  /** Heights below this are holes in the survey rather than ground. */
  floor?: number
  /** Puts the tile with this south-west corner into a grid of its size. False where there is none. */
  read(e: number, n: number, into: Grid): Promise<boolean>
}

/**
 * Decoded tiles, newest use last, shared by every layer. Sixteen windows are cut from a square
 * kilometre, so decoding it once matters; at four megabytes each they cannot all be kept.
 */
const decoded = new Map<string, { cells: number; grid: Promise<Grid | null> }>()
const KEEP_CELLS = 40e6

function decodedTile(spec: TileSpec, e: number, n: number): Promise<Grid | null> {
  const key = `${spec.name}:${e}_${n}`
  const held = decoded.get(key)
  if (held) {
    decoded.delete(key)
    decoded.set(key, held)
    return held.grid
  }
  const tile = Grid.filled(spec.side, spec.side, e, n + spec.side, 1)
  const grid = persistently(() => spec.read(e, n, tile)).then((there) => {
    if (there && spec.floor !== undefined) keepOnly(tile, (v) => !(v < spec.floor!))
    return there ? tile : null
  })
  // A failure is not remembered: a rate limit or an outage should not turn into a permanent hole.
  grid.catch(() => decoded.delete(key))
  decoded.set(key, { cells: spec.side ** 2, grid })
  let cells = [...decoded.values()].reduce((sum, t) => sum + t.cells, 0)
  for (const [old, t] of decoded) {
    if (cells <= KEEP_CELLS) break
    decoded.delete(old)
    cells -= t.cells
  }
  return grid
}

/**
 * Every tile a window reaches, not the one its middle happens to sit in: a window straddles a tile
 * boundary more often than not, and carried across from another grid it is a turned square besides.
 */
export function tileLayer(spec: TileSpec): Layer {
  const { grid, side, origin: [atE, atN] = [0, 0] } = spec
  return {
    async fill(e0, n0, size, into) {
      const project = grid === 'utm33' ? undefined : projector(grid, e0, n0, size)
      const [minE, minN, maxE, maxN] = project ? boxIn(grid, e0, n0, size) : [e0, n0, e0 + size - 1, n0 + size - 1]
      const down = (v: number, from: number) => Math.floor((v - from) / side) * side + from
      const jobs: Promise<Grid | null>[] = []
      for (let e = down(minE, atE); e <= maxE; e += side) {
        for (let n = down(minN, atN); n <= maxN; n += side) jobs.push(decodedTile(spec, e, n))
      }
      const tiles = (await Promise.all(jobs)).filter((t) => t !== null)
      for (const tile of tiles) copyInto(tile, into, project)
      return tiles.length > 0
    },
  }
}

/** The cells of `into` that `from` holds a value for. Both at a metre. */
function copyInto(from: Grid, into: Grid, project?: (e: number, n: number) => [number, number]): void {
  for (let row = 0; row < into.h; row++) {
    const n = into.n1 - row - 0.5
    for (let col = 0; col < into.w; col++) {
      const e = into.e0 + col + 0.5
      const [x, y] = project ? project(e, n) : [e, n]
      const c = Math.floor(x - from.e0)
      const r = Math.floor(from.n1 - y)
      if (c < 0 || r < 0 || c >= from.w || r >= from.h) continue
      const v = from.data[r * from.w + c]!
      if (!Number.isNaN(v)) into.data[row * into.w + col] = v
    }
  }
}

/* ------------------------------------------------------------------------------ parts of big files */

const KILOMETRE = 1000
const PART = 250

const images = new Map<string, Promise<GeoTIFFImage | null>>()

/** A GeoTIFF on a server, opened without downloading it. Null where there is no such file. */
export function remoteImage(url: string): Promise<GeoTIFFImage | null> {
  let job = images.get(url)
  if (!job) {
    job = import('geotiff')
      .then(async ({ GeoTIFF }) => {
        // Its types ask for more than the library ever calls.
        const source = new RangedFile(url) as unknown as Parameters<typeof GeoTIFF.fromSource>[0]
        return (await GeoTIFF.fromSource(source)).getImage()
      })
      .catch((e: unknown) => {
        if (e instanceof ServerError && e.status === 404) return null
        throw e
      })
    job.catch(() => images.delete(url))
    images.set(url, job)
  }
  return job
}

/**
 * Files of which only the part around the line is read, in squares of {@link PART} metres, for files or servers that make a whole one take too long. Reduced to the
 * tallest thing in each metre, as `blitGeoTiff` does, and kept in that form.
 */
export function partLayer(
  name: string,
  /** The file that holds this square kilometre. */
  open: (eKm: number, nKm: number) => Promise<GeoTIFFImage | null>,
  { grid = 'utm32', origin }: Partial<Pick<TileSpec, 'grid' | 'origin'>> = {},
): Layer {
  return tileLayer({
    name,
    grid,
    origin,
    side: PART,
    async read(e, n, into) {
      const key = `${name}:v1:${e}_${n}`
      const kept = await readCached(key)
      if (kept) {
        into.data.set(new Float32Array(kept))
        return true
      }
      const image = await open(Math.floor(e / KILOMETRE), Math.floor(n / KILOMETRE))
      if (!image) return false
      const perMetre = Math.round(1 / image.getResolution()[0]!)
      const [west, north] = image.getOrigin()
      const left = (e - west!) * perMetre
      const top = (north! - n - PART) * perMetre
      const across = PART * perMetre
      const [cells] = (await image.readRasters({
        window: [left, top, left + across, top + across],
      })) as unknown as Float32Array[]
      cells!.forEach((v, i) => {
        const at = Math.floor(i / across / perMetre) * PART + Math.floor((i % across) / perMetre)
        // Nought and -9999 are how the surveys write a cell they have nothing for.
        if (v !== 0 && v > -9998 && !(v <= into.data[at]!)) into.data[at] = v
      })
      writeCached(key, into.data.slice().buffer)
      return true
    },
  })
}
