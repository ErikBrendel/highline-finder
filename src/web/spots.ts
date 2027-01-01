import type { RigHeights } from '../shared/plan.js'
import { t } from './i18n.js'
import { spanGeometry, type LatLon, type LineSpec } from './planPoints.js'
import { report } from './report.js'
import { parseVault, type Vault } from './vault.js'

/**
 * Lines a person has kept, grouped into spots: one place, any number of lines.
 *
 * A line kept on its own is a spot with one line in it, and the UI shows it as just that line. So
 * there is one list and one kind of thing in it, whether it holds a single line or an event's twenty.
 *
 * The draft is one line apart from them: the line being planned by hand when nothing saved is being
 * edited. It is stored like the rest, so closing the tab loses nothing.
 *
 * A secret spot is one its keeper does not want on screen unless they asked for it: on private
 * land, tolerated as long as it stays quiet, or simply theirs. Once a password is set, it is stored
 * as a placeholder here, a shell with no lines, and its content sealed beside it -- see vault.ts.
 */

export interface SpotLine extends LineSpec {
  id: string
  /** Free text. The first line is the title, the rest are notes. */
  name: string
  a: LatLon
  b: LatLon
}

export interface Spot {
  id: string
  /** Only shown once the spot holds more than one line. */
  name: string
  lines: SpotLine[]
  edited: number
  secret: boolean
}

export interface Library {
  spots: Spot[]
  draft: SpotLine | null
}

/** How far from a saved spot a new line is offered to it rather than to a spot of its own. */
export const NEARBY_METRES = 10_000

export const STORE_KEY = 'highline-finder.spots'

export const newId = () => crypto.randomUUID()

/** A sealed secret spot whose content this tab has not opened. */
export const isShell = (s: Spot) => s.secret && !s.lines.length

const shell = (s: Spot): Spot => ({ id: s.id, name: '', lines: [], edited: s.edited, secret: true })

/** The library as stored once a password is set: every secret spot reduced to its shell. */
export const sealedForm = (lib: Library): Library => ({
  ...lib,
  spots: lib.spots.map((s) => (s.secret ? shell(s) : s)),
})

/** A stored library with the shells filled in from what this tab has opened. */
export const opened = (lib: Library, known: Map<string, Spot>): Library => ({
  ...lib,
  spots: lib.spots.map((s) => (isShell(s) ? known.get(s.id) ?? s : s)),
})

export const titleOf = (text: string) => text.split('\n')[0]!.trim()

export const defaultLineName = (a: LatLon, b: LatLon) => {
  const metres = Math.round(spanGeometry(a, b).length)
  return t(`${metres} m line`, `${metres}-m-Line`)
}

/** A line without a name of its own is called by its length, worked out each time so it stays true. */
export const lineTitle = (l: Pick<SpotLine, 'name' | 'a' | 'b'>) => titleOf(l.name) || defaultLineName(l.a, l.b)

/**
 * A spot is called by its own name. Its lines' names are only shown once it holds more than one:
 * a spot of one line is that line, and the name given when it was saved is the spot's.
 */
export function spotTitle(s: Spot): string {
  return titleOf(s.name) || (s.lines[0] ? lineTitle(s.lines[0]) : t('Untitled', 'Ohne Namen'))
}

const byPlace = (p: LatLon, q: LatLon) => p.lat - q.lat || p.lon - q.lon

/** A spot's lines shortest first, each with its index in the spot; equal lengths by where they lie. */
export const linesInOrder = (lines: SpotLine[]) =>
  lines
    .map((line, index) => ({ line, index, metres: spanGeometry(line.a, line.b).length }))
    .sort((p, q) => p.metres - q.metres || byPlace(p.line.a, q.line.a) || byPlace(p.line.b, q.line.b))

const names = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' })

/** Spots by name, and spots of the same name by where their shortest line lies. */
export function spotsInOrder(spots: Spot[]): Spot[] {
  const at = (s: Spot) => linesInOrder(s.lines)[0]?.line.a
  return spots
    .map((s) => ({ s, title: spotTitle(s), at: at(s) }))
    .sort((p, q) =>
      names.compare(p.title, q.title) || (p.at && q.at ? byPlace(p.at, q.at) : 0) || (p.s.id < q.s.id ? -1 : 1))
    .map(({ s }) => s)
}

/** Appends to the title, leaving the notes under it alone. */
export function retitled(text: string, suffix: string): string {
  const [first, ...rest] = text.split('\n')
  return [`${first}${suffix}`, ...rest].join('\n')
}

const samePoint = (p: LatLon, q: LatLon) =>
  Math.abs(p.lat - q.lat) < 1e-7 && Math.abs(p.lon - q.lon) < 1e-7

export const sameAnchors = (l: { a: LatLon; b: LatLon }, a: LatLon, b: LatLon) =>
  samePoint(l.a, a) && samePoint(l.b, b)

/** Saved spots with an anchor within `within` metres of any of `at`, nearest first. */
export function nearbySpots(spots: Spot[], at: LatLon[], within = NEARBY_METRES): { spot: Spot; metres: number }[] {
  return spots
    .map((spot) => ({
      spot,
      metres: Math.min(
        ...spot.lines.flatMap((l) => [l.a, l.b]).flatMap((p) => at.map((q) => spanGeometry(p, q).length)),
      ),
    }))
    .filter((n) => n.metres <= within)
    .sort((p, q) => p.metres - q.metres)
}

/** The saved spot and line with exactly these anchors, if any. */
export function findLine(spots: Spot[], a: LatLon, b: LatLon): { spot: Spot; index: number } | null {
  for (const spot of spots) {
    const index = spot.lines.findIndex((l) => sameAnchors(l, a, b))
    if (index >= 0) return { spot, index }
  }
  return null
}

const content = (s: Spot) =>
  JSON.stringify({ name: s.name, lines: s.lines.map(({ id: _, ...rest }) => rest) })

/**
 * Adds what is not there yet and never overwrites: a spot that exists here in another state comes
 * in as a copy beside it, so importing can lose nothing.
 */
export function merged(mine: Spot[], incoming: Spot[]): { spots: Spot[]; added: number } {
  const out = [...mine]
  let added = 0
  for (const spot of incoming) {
    const held = out.find((s) => s.id === spot.id)
    if (held && content(held) === content(spot)) continue
    if (out.some((s) => content(s) === content(spot))) continue
    added++
    if (!held) {
      out.push(spot)
      continue
    }
    out.push({ ...spot, id: newId(), name: retitled(spot.name || spotTitle(spot), t(' (imported)', ' (importiert)')) })
  }
  return { spots: out, added }
}

/** Whether two spots hold the same lines, in whatever order. */
export const sameLines = (s: Spot, t: Spot) =>
  s.lines.length === t.lines.length && t.lines.every((l) => s.lines.some((m) => sameAnchors(m, l.a, l.b)))

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const isPoint = (v: unknown): v is LatLon =>
  !!v && typeof v === 'object' && isNum((v as LatLon).lat) && isNum((v as LatLon).lon)

function asLine(raw: unknown): SpotLine | null {
  if (!raw || typeof raw !== 'object') return null
  const l = raw as Record<string, unknown>
  if (!isPoint(l.a) || !isPoint(l.b)) return null
  const rig = l.rig as RigHeights | null | undefined
  return {
    id: typeof l.id === 'string' ? l.id : newId(),
    name: typeof l.name === 'string' ? l.name : '',
    a: { lat: l.a.lat, lon: l.a.lon },
    b: { lat: l.b.lat, lon: l.b.lon },
    rig: rig && isNum(rig.a) && isNum(rig.b) ? { a: rig.a, b: rig.b } : null,
    sag: isNum(l.sag) ? l.sag : null,
  }
}

function asSpot(raw: unknown): Spot | null {
  if (!raw || typeof raw !== 'object') return null
  const s = raw as Record<string, unknown>
  if (!Array.isArray(s.lines)) return null
  return {
    id: typeof s.id === 'string' ? s.id : newId(),
    name: typeof s.name === 'string' ? s.name : '',
    lines: s.lines.map(asLine).filter((l): l is SpotLine => l !== null),
    edited: isNum(s.edited) ? s.edited : Date.now(),
    secret: s.secret === true,
  }
}

/** Secret spots in an export file, encrypted under the password of the library they came from. */
export interface SealedExport {
  vault: Vault
  spots: { id: string; data: string }[]
}

export interface ExportFile {
  spots: Spot[]
  sealed: SealedExport | null
}

/** Spots out of an export file. Throws on anything that is not one. */
export function parseExport(text: string): ExportFile {
  const raw = JSON.parse(text) as { spots?: unknown; sealed?: { vault?: unknown; spots?: unknown } }
  if (!Array.isArray(raw?.spots)) throw new Error(t('not a Highline Finder export', 'kein Export aus dem Highline Finder'))
  const vault = parseVault(raw.sealed?.vault)
  const sealed = Array.isArray(raw.sealed?.spots)
    ? (raw.sealed.spots as { id?: unknown; data?: unknown }[]).filter(
        (s): s is { id: string; data: string } => typeof s?.id === 'string' && typeof s.data === 'string',
      )
    : []
  return {
    spots: raw.spots.map(asSpot).filter((s): s is Spot => s !== null && s.lines.length > 0),
    sealed: vault && sealed.length ? { vault, spots: sealed.map(({ id, data }) => ({ id, data })) } : null,
  }
}

/** One spot as sealed under a password, and back. The id is the label, as in storage. */
export const spotText = (s: Spot) => JSON.stringify(s)
export const spotOfText = (text: string) => asSpot(JSON.parse(text))

export const exportText = (spots: Spot[], sealed: SealedExport | null = null) =>
  JSON.stringify({ app: 'highline-finder', version: 2, spots, ...(sealed && { sealed }) }, null, 1)

type Packed = [string, [string, number, number, number, number, number | null, number | null, number | null][]]

const round = (v: number, digits: number) => Number(v.toFixed(digits))

/**
 * A spot as a link fragment: compact JSON in base64url, small enough for a chat message with twenty
 * lines in it. A fragment rather than a parameter, so it never reaches a server log.
 */
export function spotHash(s: Spot): string {
  const packed: Packed = [
    s.name,
    s.lines.map((l) => [
      l.name,
      round(l.a.lat, 7), round(l.a.lon, 7), round(l.b.lat, 7), round(l.b.lon, 7),
      l.rig ? round(l.rig.a, 2) : null, l.rig ? round(l.rig.b, 2) : null,
      l.sag,
    ]),
  ]
  const binary = String.fromCharCode(...new TextEncoder().encode(JSON.stringify(packed)))
  return `spot=${btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')}`
}

/** The spot a link fragment carries, with ids of its own; null when there is none or it is broken. */
export function spotFromHash(hash: string): Spot | null {
  const raw = new URLSearchParams(hash.replace(/^#/, '')).get('spot')
  if (!raw) return null
  try {
    const binary = atob(raw.replace(/-/g, '+').replace(/_/g, '/'))
    const packed = JSON.parse(new TextDecoder().decode(Uint8Array.from(binary, (c) => c.charCodeAt(0)))) as unknown
    if (!Array.isArray(packed) || !Array.isArray(packed[1])) return null
    const spot = asSpot({
      name: packed[0],
      lines: (packed[1] as unknown[]).map((l) =>
        Array.isArray(l) && {
          name: l[0],
          a: { lat: l[1], lon: l[2] },
          b: { lat: l[3], lon: l[4] },
          rig: { a: l[5], b: l[6] },
          sag: l[7],
        },
      ),
    })
    return spot?.lines.length ? { ...spot, id: newId(), lines: spot.lines.map((l) => ({ ...l, id: newId() })) } : null
  } catch (e) {
    report('reading a shared spot', e)
    return null
  }
}

export function parseLibrary(text: string | null): Library {
  const raw = JSON.parse(text ?? 'null') as { spots?: unknown; draft?: unknown } | null
  const spots = Array.isArray(raw?.spots) ? raw.spots.map(asSpot).filter((s): s is Spot => s !== null) : []
  return { spots, draft: asLine(raw?.draft) }
}

export function loadLibrary(): Library {
  try {
    return parseLibrary(localStorage.getItem(STORE_KEY))
  } catch (e) {
    report('reading the saved lines', e)
    return { spots: [], draft: null }
  }
}

/** `sealing` once a password is set: secret spots are then written as shells. False where it could not be stored. */
export function storeLibrary(lib: Library, sealing: boolean): boolean {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(sealing ? sealedForm(lib) : lib))
    return true
  } catch (e) {
    report('storing the saved lines', e)
    return false
  }
}

/** The library as it reads back from storage, so it compares equal to what another tab stored. */
export const normalized = (lib: Library) => parseLibrary(JSON.stringify(lib))

/**
 * This tab's change, `base` to `next`, applied to what is stored now, which another tab may have
 * changed since this one last read it. Only the spots this tab touched and the draft, if it touched
 * it, are taken from `next`; everything else stays as stored. A spot changed here and removed
 * elsewhere comes back, so neither tab loses an edit. Whatever is unchanged keeps its object.
 */
export function rebased(base: Library, next: Library, stored: Library): Library {
  const kept = new Set(next.spots.map((s) => s.id))
  const removed = new Set(base.spots.filter((s) => !kept.has(s.id)).map((s) => s.id))
  const touched = new Map(next.spots.filter((s) => !base.spots.includes(s)).map((s) => [s.id, s]))
  const asBefore = <T>(theirs: T, mine: T | undefined) => (JSON.stringify(theirs) === JSON.stringify(mine) ? mine! : theirs)
  const spots = stored.spots
    .filter((s) => !removed.has(s.id))
    .map((s) => touched.get(s.id) ?? asBefore(s, base.spots.find((t) => t.id === s.id)))
  for (const s of touched.values()) if (!spots.some((t) => t.id === s.id)) spots.push(s)
  return { spots, draft: next.draft === base.draft ? asBefore(stored.draft, base.draft) : next.draft }
}

/** Calls `changed` whenever another tab stores the library. */
export function watchLibrary(changed: (lib: Library) => void): () => void {
  const onStorage = (e: StorageEvent) => {
    if (e.key === STORE_KEY || e.key === null) changed(loadLibrary())
  }
  addEventListener('storage', onStorage)
  return () => removeEventListener('storage', onStorage)
}
