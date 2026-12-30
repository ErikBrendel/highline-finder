import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { readFile, writeFile } from 'node:fs/promises'
import sharp from 'sharp'
import { DEFAULT_PARAMS } from '../pipeline/params.js'
import { MERCATOR_HALF, toUtm33 } from '../shared/geo.js'
import type { Pos } from '../shared/grid.js'
import { planLine, type PlannedLine, type RigHeights } from '../shared/plan.js'
import { VIEWER_PROFILE } from '../shared/profile.js'
import { nearState } from '../web/coverage.js'
import type { LatLon } from '../web/planPoints.js'
import { exportText, spotHash, type ExportFile, type Spot } from '../web/spots.js'
import { ORTHO_SURVEYS } from '../web/surveys.js'
import { ensureTerrain, groundSampler, roofs, surfaceSampler } from '../web/terrain.js'
import { crossAtAnchor } from './crossing.js'
import { prepareTerrain } from './nodeTerrain.js'
import { distance, fitSheet, type Pin, type XY } from './sheetFit.js'

/**
 * Turns documentation of real lines (plans, tables, photos) into lines of this app.
 *
 * Everything lives in one JSON file, a `Site`, which an agent edits by hand between the commands.
 * The way of working is in .claude/skills/place-lines/SKILL.md.
 */

const USAGE = `npm run place -- <command> <site.json> [line names] [options]

  fit     sets the ends of lines drawn on a sheet from its pins; overwrites their a and b
  map     draws the lines over the ground   --base photo|terrain|surface  --at x,y  --size m  --out file.png
  ground  prints ground heights, one per metre, between two corners   ground <site.json> x,y x,y
  photos  lists where photos were taken, in metres from the origin   photos <site.json> <files or folders>
  check   measures the lines as the app does, against their documented length and each other
  tune    moves the ends to better ground nearby   --reach m (default 8)
  export  writes a file the app imports, and prints a link that opens the lines   --out file.json
          --into file.json updates the spot of that name in an export file instead, line by line by name

Without line names a command takes all lines.`

type End = 'a' | 'b'

interface PlacedLine {
  name: string
  /** Documented length in metres, or null. */
  length: number | null
  /** Where the line is drawn, for `fit`. */
  drawn: { sheet: string; a: XY; b: XY } | null
  /** The ends, in metres east and north of the origin. Null until they are known. */
  a: XY | null
  b: XY | null
  /** Ends bolted into a cliff face. `tune` keeps all others off steep ground. */
  bolted: End[]
  rig: RigHeights | null
}

interface Site {
  name: string
  origin: LatLon
  sheets: Record<string, { pins: Pin[] }>
  lines: PlacedLine[]
}

type Located = PlacedLine & { a: XY; b: XY }

const fine = { ...DEFAULT_PARAMS, ...VIEWER_PROFILE }

const RADIUS = 6378137
const FLATTENING = 1 / 298.257223563

/** Metres per degree north and east at the origin. Good to centimetres within a kilometre of it. */
function degreeMetres({ lat }: LatLon): { north: number; east: number } {
  const e2 = FLATTENING * (2 - FLATTENING)
  const s = Math.sin((lat * Math.PI) / 180)
  const w = Math.sqrt(1 - e2 * s * s)
  const perRadian = Math.PI / 180
  return {
    north: ((RADIUS * (1 - e2)) / w ** 3) * perRadian,
    east: (RADIUS / w) * Math.cos((lat * Math.PI) / 180) * perRadian,
  }
}

function toLatLon(origin: LatLon, [x, y]: XY): LatLon {
  const m = degreeMetres(origin)
  return { lat: origin.lat + y / m.north, lon: origin.lon + x / m.east }
}

function toPos(origin: LatLon, at: XY): Pos {
  const { lat, lon } = toLatLon(origin, at)
  const [e, n] = toUtm33(lat, lon)
  return { e, n }
}

function toMetres(origin: LatLon, { lat, lon }: LatLon): XY {
  const m = degreeMetres(origin)
  return [(lon - origin.lon) * m.east, (lat - origin.lat) * m.north]
}

const fixed = (v: number, digits = 1) => Number(v.toFixed(digits))
const rounded = ([x, y]: XY): XY => [fixed(x), fixed(y)]

function fit(site: Site, lines: PlacedLine[]): void {
  for (const [name, { pins }] of Object.entries(site.sheets)) {
    const drawn = site.lines.flatMap((l) => (l.drawn?.sheet === name ? [{ ...l.drawn, metres: l.length }] : []))
    const toGround = fitSheet(pins, drawn.flatMap(({ a, b, metres }) => (metres === null ? [] : [{ a, b, metres }])))
    console.log(`${name}: pins are off by ${pins.map((p) => distance(toGround(p.px), p.at).toFixed(1)).join(', ')} m`)
    for (const l of lines) {
      if (l.drawn?.sheet !== name) continue
      l.a = rounded(toGround(l.drawn.a))
      l.b = rounded(toGround(l.drawn.b))
    }
  }
}

interface View {
  centre: XY
  /** Metres across. */
  size: number
}

const PIXELS = 1600

async function photo(origin: LatLon, view: View): Promise<Buffer> {
  const at = toLatLon(origin, view.centre)
  const survey = ORTHO_SURVEYS.find((s) => s.states.some((state) => nearState(state, at.lon, at.lat, 0)))
  if (!survey) throw new Error('no aerial photo service for this state; use --base terrain or surface')
  const x = (at.lon * MERCATOR_HALF) / 180
  const y = Math.log(Math.tan(((90 + at.lat) * Math.PI) / 360)) * RADIUS
  const half = view.size / 2 / Math.cos((at.lat * Math.PI) / 180)
  const url = survey.url
    .replace('WIDTH=256&HEIGHT=256', `WIDTH=${PIXELS}&HEIGHT=${PIXELS}`)
    .replace('{bbox-epsg-3857}', [x - half, y - half, x + half, y + half].join(','))
  const res = await fetch(url)
  if (!res.ok || !res.headers.get('content-type')?.startsWith('image/')) {
    throw new Error(`the aerial photo service answered ${res.status} ${(await res.text()).slice(0, 200)}`)
  }
  return Buffer.from(await res.arrayBuffer())
}

/** The slope in grey, black at 60 degrees: cliff edges and ledges stand out, whatever they face. */
async function slopes(origin: LatLon, view: View, sampler: typeof groundSampler): Promise<Buffer> {
  const corner = (sx: number, sy: number) =>
    toPos(origin, [view.centre[0] + (sx * view.size) / 2, view.centre[1] + (sy * view.size) / 2])
  const nw = corner(-1, 1)
  const ne = corner(1, 1)
  const sw = corner(-1, -1)
  const middle = toPos(origin, view.centre)
  await ensureTerrain(middle, middle, view.size * 0.75)
  const pixels = Buffer.alloc(PIXELS * PIXELS)
  for (let j = 0; j < PIXELS; j++) {
    for (let i = 0; i < PIXELS; i++) {
      const [u, v] = [(i + 0.5) / PIXELS, (j + 0.5) / PIXELS]
      const e = nw.e + (ne.e - nw.e) * u + (sw.e - nw.e) * v
      const n = nw.n + (ne.n - nw.n) * u + (sw.n - nw.n) * v
      const rise = Math.hypot(
        sampler.sample(e + 0.5, n) - sampler.sample(e - 0.5, n),
        sampler.sample(e, n + 0.5) - sampler.sample(e, n - 0.5),
      )
      pixels[j * PIXELS + i] = 255 * (1 - Math.min(1, Math.atan(rise) / (Math.PI / 3)))
    }
  }
  return sharp(pixels, { raw: { width: PIXELS, height: PIXELS, channels: 1 } }).png().toBuffer()
}

const escaped = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;')

/** The grid in metres from the origin, the lines, and a ring around each end. */
function overlay(view: View, lines: Located[]): string {
  const scale = PIXELS / view.size
  const px = ([x, y]: XY): XY => [
    fixed((x - view.centre[0] + view.size / 2) * scale),
    fixed((view.centre[1] + view.size / 2 - y) * scale),
  ]
  const step = [5, 10, 20, 50, 100, 200, 500].find((s) => view.size / s <= 12) ?? 1000
  const ticks = (middle: number) => {
    const first = Math.ceil((middle - view.size / 2) / step)
    return Array.from({ length: Math.floor((middle + view.size / 2) / step) - first + 1 }, (_, i) => (first + i) * step)
  }
  const text = (x: number, y: number, s: string, color: string) =>
    `<text x="${x}" y="${y}" fill="${color}" stroke="#000" stroke-width="4" paint-order="stroke">${escaped(s)}</text>`
  const grid = [
    ...ticks(view.centre[0]).map((v) => {
      const [x] = px([v, 0])
      return `<path d="M${x} 0V${PIXELS}" stroke="#0cc"/>${text(x + 3, 20, String(v), '#ff0')}`
    }),
    ...ticks(view.centre[1]).map((v) => {
      const [, y] = px([0, v])
      return `<path d="M0 ${y}H${PIXELS}" stroke="#0cc"/>${text(3, y - 4, String(v), '#ff0')}`
    }),
  ]
  const drawn = lines.map((l, i) => {
    const [ax, ay] = px(l.a)
    const [bx, by] = px(l.b)
    // Lines from one anchor cover each other's names in the middle, so each goes to another place.
    const t = 0.3 + 0.1 * (i % 5)
    return (
      `<path d="M${ax} ${ay}L${bx} ${by}" stroke="#f0f" stroke-width="2"/>` +
      `<circle cx="${ax}" cy="${ay}" r="7" fill="none" stroke="#f0f" stroke-width="2"/>` +
      `<rect x="${bx - 6}" y="${by - 6}" width="12" height="12" fill="none" stroke="#f0f" stroke-width="2"/>` +
      text(ax + (bx - ax) * t, ay + (by - ay) * t, l.name, '#fff')
    )
  })
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${PIXELS}" height="${PIXELS}" ` +
    `font-family="sans-serif" font-size="18">${[...grid, ...drawn].join('')}</svg>`
  )
}

function viewOf(lines: Located[], at: string | null, size: string | null): View {
  const ends = lines.flatMap((l) => [l.a, l.b])
  const range = (i: 0 | 1) => {
    const values = ends.map((p) => p[i])
    return ends.length ? [Math.min(...values), Math.max(...values)] : [-150, 150]
  }
  const [x0, x1] = range(0) as XY
  const [y0, y1] = range(1) as XY
  return {
    centre: at ? (parseXY(at)) : [(x0 + x1) / 2, (y0 + y1) / 2],
    size: size ? Number(size) : Math.max(x1 - x0, y1 - y0) + 40,
  }
}

function measure(site: Site, l: Located, p = fine): PlannedLine | null {
  return planLine(
    toPos(site.origin, l.a), toPos(site.origin, l.b),
    groundSampler, surfaceSampler, p.sagRatio, p, l.rig, { roofs },
  )
}

const loadAround = (site: Site, l: Located, margin: number) =>
  ensureTerrain(toPos(site.origin, l.a), toPos(site.origin, l.b), margin)

const parseXY = (text: string) => text.split(',').map(Number) as XY

async function ground(site: Site, corners: XY[]): Promise<void> {
  if (corners.length !== 2) throw new Error('ground needs two corners: x,y x,y')
  const [[x0, y0], [x1, y1]] = corners as [XY, XY]
  const range = (from: number, to: number) =>
    Array.from({ length: Math.abs(to - from) + 1 }, (_, i) => Math.min(from, to) + i)
  await ensureTerrain(toPos(site.origin, [x0, y0]), toPos(site.origin, [x1, y1]), Math.hypot(x1 - x0, y1 - y0) / 2 + 5)
  const row = (cells: string[]) => console.log(cells.map((c) => c.padStart(7)).join(''))
  const columns = range(x0, x1)
  row(['y \\ x', ...columns.map(String)])
  for (const y of range(y0, y1).reverse()) {
    row([String(y), ...columns.map((x) => {
      const { e, n } = toPos(site.origin, [x, y])
      return groundSampler.sample(e, n).toFixed(1)
    })])
  }
}

interface PhotoTags {
  FileName: string
  GPSLatitude?: number
  GPSLongitude?: number
  GPSHPositioningError?: number
  GPSImgDirection?: number
}

function photos(site: Site, paths: string[]): void {
  if (!paths.length) throw new Error('photos needs files or folders')
  const tags = ['FileName', 'GPSLatitude', 'GPSLongitude', 'GPSHPositioningError', 'GPSImgDirection']
  const read = execFileSync('exiftool', ['-json', '-n', '-q', ...tags.map((t) => `-${t}`), '--', ...paths], {
    encoding: 'utf8', maxBuffer: 1e8,
  })
  for (const p of JSON.parse(read) as PhotoTags[]) {
    if (p.GPSLatitude === undefined || p.GPSLongitude === undefined) {
      console.log(`${p.FileName}: no position`)
      continue
    }
    const at = rounded(toMetres(site.origin, { lat: p.GPSLatitude, lon: p.GPSLongitude }))
    const error = p.GPSHPositioningError === undefined ? '' : `, good to ${p.GPSHPositioningError.toFixed(0)} m`
    const facing = p.GPSImgDirection === undefined ? '' : `, facing ${p.GPSImgDirection.toFixed(0)}°`
    console.log(`${p.FileName}: ${at.join(',')}${error}${facing}`)
  }
}

/** A documented length is often rounded, so only a difference beyond this share of it is worth a word. */
const LENGTH_OFF = 0.05

async function check(site: Site, lines: Located[]): Promise<void> {
  const row = (cells: (string | number)[]) =>
    console.log(cells.map((c, i) => (i ? String(c).padStart(9) : String(c).padEnd(8))).join(''))
  row(['line', 'length', 'documented', 'ground a', 'ground b', 'off level', 'height', 'clearance'])
  for (const l of lines) {
    await loadAround(site, l, 30)
    const r = measure(site, l)
    if (!r) {
      console.log(`${l.name}: no terrain under this line`)
      continue
    }
    const c = r.candidate
    row([
      l.name, c.length.toFixed(1), l.length ?? '-', c.a.ground.toFixed(1), c.b.ground.toFixed(1),
      c.offLevel.toFixed(1), c.exposure.toFixed(1), c.clearanceMin.toFixed(1),
    ])
    const off = l.length === null ? 0 : c.length / l.length - 1
    const crossed = site.lines
      .filter((o): o is Located => o !== l && o.a !== null && o.b !== null && crossAtAnchor(l, o as Located))
      .map((o) => `crosses ${o.name} right beside their anchors: are two ends swapped?`)
    const long = Math.abs(off) > LENGTH_OFF
      ? [`${Math.abs(off * 100).toFixed(0)} % ${off > 0 ? 'longer' : 'shorter'} than documented`]
      : []
    for (const v of [...long, ...crossed, ...r.violations]) console.log(`           ${v}`)
  }
}

/** Height difference between the ends, as a share of the length, that says nothing against a line. */
const LEVEL_ENOUGH = 0.03

/** Metres of ground, summed along the line, that stand higher than the sagging line. */
function buried({ candidate: c }: PlannedLine): number {
  const ground = c.profile!.ground
  const step = c.length / (ground.length - 1)
  return ground.reduce((sum, g, i) => {
    const t = i / (ground.length - 1)
    const line = c.a.anchor + (c.b.anchor - c.a.anchor) * t - 4 * c.sag * t * (1 - t)
    return sum + Math.max(0, g - line) * step
  }, 0)
}

/** How much the ground differs within two metres: little on a ledge or edge, a lot on a cliff face. */
function steepness({ e, n }: Pos): number {
  const heights = [0, 1, 2, 3, 4, 5, 6, 7].map((k) =>
    groundSampler.sample(e + 2 * Math.cos((k * Math.PI) / 4), n + 2 * Math.sin((k * Math.PI) / 4)))
  return Math.max(...heights) - Math.min(...heights)
}

/**
 * What is wrong with a line at these ends, as a sum of squares: the distance from where the
 * documents put it, a length other than documented, unbolted ends on a cliff face, ends far off level, ground
 * above the line.
 */
function misfit(site: Site, l: Located, from: Located, reach: number): number {
  const r = measure(site, l, DEFAULT_PARAMS)
  if (!r) return Infinity
  const moved = (distance(l.a, from.a) ** 2 + distance(l.b, from.b) ** 2) / (reach / 2) ** 2
  const length = l.length === null ? 0 : ((r.candidate.length - l.length) / 1.5) ** 2
  const steep = (['a', 'b'] as const)
    .filter((end) => !l.bolted.includes(end))
    .reduce((s, end) => s + Math.max(0, steepness(toPos(site.origin, l[end])) - 2) ** 2 / 4, 0)
  const tilt = (Math.max(0, r.candidate.offLevel - LEVEL_ENOUGH * r.candidate.length) / 2) ** 2
  return moved + length + steep + tilt + buried(r) / 5
}

async function tune(site: Site, lines: Located[], reach: number): Promise<void> {
  for (const line of lines) {
    await loadAround(site, line, reach + 30)
    const from: Located = { ...line }
    let best = misfit(site, line, from, reach)
    const before = best
    // One end at a time, each against the other's new place, until neither moves.
    for (let moved = true; moved; ) {
      moved = false
      for (const end of ['a', 'b'] as const) {
        for (let dx = -reach; dx <= reach; dx++) {
          for (let dy = -reach; dy <= reach; dy++) {
            if (Math.hypot(dx, dy) > reach) continue
            const at = rounded([from[end][0] + dx, from[end][1] + dy])
            const cost = misfit(site, { ...line, [end]: at }, from, reach)
            if (cost >= best - 1e-6) continue
            best = cost
            line[end] = at
            moved = true
          }
        }
      }
    }
    const by = (end: End) => distance(line[end], from[end]).toFixed(1)
    console.log(`${line.name}: a moved ${by('a')} m, b ${by('b')} m, misfit ${before.toFixed(1)} -> ${best.toFixed(1)}`)
  }
}

/** Ids that stay the same from one export to the next, so importing again adds nothing twice. */
const stableId = (text: string) => createHash('sha1').update(text).digest('hex').slice(0, 12)

const asSpot = (site: Site, lines: Located[]): Spot => ({
  id: stableId(site.name),
  name: site.name,
  lines: lines.map((l) => {
    const place = (p: XY): LatLon => {
      const { lat, lon } = toLatLon(site.origin, p)
      return { lat: fixed(lat, 7), lon: fixed(lon, 7) }
    }
    return { id: stableId(`${site.name}/${l.name}`), name: l.name, a: place(l.a), b: place(l.b), rig: l.rig, sag: null }
  }),
  edited: 0,
  secret: false,
})

/** Puts the lines into an export file: known names move and keep their id, new ones are added. */
async function exportInto(path: string, spot: Spot): Promise<void> {
  const file = JSON.parse(await readFile(path, 'utf8')) as ExportFile
  const known = file.spots.find((s) => s.name === spot.name)
  if (!known) throw new Error(`no spot called ${spot.name} in ${path}`)
  const added = spot.lines.filter(({ name, a, b, rig }) => {
    const line = known.lines.find((l) => l.name === name)
    if (line) Object.assign(line, { a, b, rig })
    return !line
  })
  known.lines.push(...added)
  await writeFile(path, `${JSON.stringify(file, null, 2)}\n`)
  console.log(`${path}: ${spot.lines.length - added.length} updated, added: ${added.map((l) => l.name).join(', ') || 'none'}`)
}

function parseArgs(args: string[]) {
  const options = new Map<string, string>()
  const words: string[] = []
  for (let i = 0; i < args.length; i++) {
    if (args[i]!.startsWith('--')) options.set(args[i]!.slice(2), args[++i] ?? '')
    else words.push(args[i]!)
  }
  const [command, file, ...rest] = words
  return { command, file, rest, option: (name: string) => options.get(name) ?? null }
}

async function main() {
  const { command, file, rest, option } = parseArgs(process.argv.slice(2))
  if (!command || !file) return console.log(USAGE)
  const site = JSON.parse(await readFile(file, 'utf8')) as Site
  if (command === 'photos') return photos(site, rest)
  if (command === 'ground') {
    await prepareTerrain()
    return ground(site, rest.map(parseXY))
  }
  const names = rest
  const unknown = names.filter((n) => !site.lines.some((l) => l.name === n))
  if (unknown.length) throw new Error(`no line called ${unknown.join(', ')} in ${file}`)
  const chosen = site.lines.filter((l) => !names.length || names.includes(l.name))
  const located = chosen.filter((l): l is Located => l.a !== null && l.b !== null)
  const save = () => writeFile(file, `${JSON.stringify(site, null, 1)}\n`)
  const beside = (suffix: string) => option('out') ?? file.replace(/(\.json)?$/, suffix)

  await prepareTerrain()
  switch (command) {
    case 'fit':
      fit(site, chosen)
      return save()
    case 'map': {
      const base = option('base') ?? 'terrain'
      const view = viewOf(located, option('at'), option('size'))
      const picture = base === 'photo'
        ? await photo(site.origin, view)
        : await slopes(site.origin, view, base === 'surface' ? surfaceSampler : groundSampler)
      const out = beside(`-${base}.png`)
      // Composited in colour: over the one-channel slope picture the lines would come out grey.
      await sharp(picture).toColourspace('srgb').composite([{ input: Buffer.from(overlay(view, located)) }]).png().toFile(out)
      return console.log(out)
    }
    case 'check':
      return check(site, located)
    case 'tune':
      await tune(site, located, Number(option('reach') ?? 8))
      return save()
    case 'export': {
      const spot = asSpot(site, located)
      const into = option('into')
      if (into !== null) return exportInto(into, spot)
      const out = beside('-spot.json')
      await writeFile(out, exportText([spot]))
      console.log(`${out}\nhttp://localhost:5173/highline-finder/#${spotHash(spot)}`)
      return
    }
    default:
      console.log(USAGE)
  }
}

main().catch((e: unknown) => {
  console.error(e)
  process.exit(1)
})
