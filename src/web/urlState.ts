import { LINE_KINDS, type LineKind } from '../shared/types.js'
import { NO_LINE, type LatLon, type LineSpec } from './planPoints.js'

/**
 * The part of the app's state that belongs in the URL, so a view can be shared.
 *
 * Pure parse and serialise, no map or React involvement, because the interesting behaviour is the
 * round trip and that is worth testing directly.
 *
 * The viewport is a rectangle rather than centre and zoom: the point of a shared link is that the
 * recipient sees the same ground, and centre-plus-zoom shows a different area on a different sized
 * window. The cost is that reopening and resharing on a differently shaped window widens the
 * rectangle slightly, since a fitted view is a superset of what was asked for.
 *
 * Only what differs from the default is written. A link to the default view is the bare page, and
 * every parameter present in a URL is something the sharer actually changed -- which makes a shared
 * link readable, and means adding a new control with a new default does not invalidate old links.
 *
 * An open line is stored as its two points and rig heights, and nothing else: a line picked from the
 * dataset is measured live from those like any other, so a link to it survives the dataset being
 * regenerated or not being loaded at all.
 */

/** Slider positions, and the values at which each slider is not filtering anything. */
export interface Filters {
  minScore: number
  minLength: number
  /**
   * Top of the length band. Infinity is "not filtering", which is what keeps it out of a link until
   * the thumb is actually moved -- the slider's own maximum comes from the data and would otherwise
   * be written into every URL as if the sharer had chosen it.
   */
  maxLength: number
  minExposure: number
  maxCanopy: number
  maxOffLevel: number
  /** The fall depth a found line has to clear the terrain at, % of span. */
  minSag: number
}

export const FILTER_DEFAULTS: Filters = {
  minScore: 0,
  minLength: 0,
  maxLength: Infinity,
  minExposure: 0,
  maxCanopy: 100,
  maxOffLevel: 100,
  minSag: 0,
}

/** URL parameter name per filter, kept short enough to read in a shared link. */
const FILTER_PARAMS: Record<keyof Filters, string> = {
  minScore: 'score',
  minLength: 'len',
  maxLength: 'maxlen',
  minExposure: 'air',
  maxCanopy: 'canopy',
  maxOffLevel: 'level',
  minSag: 'fall',
}

/**
 * The two searches whose lines the map can show. The survey search ran on Brandenburg's own survey
 * data, the nationwide one on data every state has.
 */
export type SearchName = 'survey' | 'nationwide'

export interface UrlState {
  /** south, west, north, east. */
  bbox: [number, number, number, number] | null
  line: LineSpec
  /** The open line's name, when it has one of its own. */
  name: string | null
  /** Basemap blend position. Left unclamped here; the caller owns the valid range. */
  basemapMix: number | null
  /** Layer toggles. Null means the default, which is on for both. */
  showLines: boolean | null
  showHotspots: boolean | null
  /**
   * The searched-area outlines, default off. Written only when switched on, so it stays out of an
   * ordinary link -- but a link showing them is usually a link *about* them, which is exactly when
   * it should survive being shared.
   */
  showAreas: boolean | null
  /**
   * Whether the open line is being looked at full screen. Default off, so it is written only when
   * on -- and a link that was sent from the full view is a link to that view of the line.
   */
  full: boolean | null
  /** Whose lines Brandenburg shows. Null is the survey search, which is the default. */
  brandenburg: SearchName | null
  /** Anchor classes shown. Null means all of them, which is the default. */
  kinds: LineKind[] | null
  /** Only the sliders that have been moved off {@link FILTER_DEFAULTS}. */
  filters: Partial<Filters>
}

const EMPTY: UrlState = {
  bbox: null,
  line: NO_LINE,
  name: null,
  basemapMix: null,
  showLines: null,
  showHotspots: null,
  showAreas: null,
  full: null,
  brandenburg: null,
  kinds: null,
  filters: {},
}

/**
 * 7 decimals of a degree is ~1.1 cm, which is what the anchor optimiser settles to.
 *
 * It used to be 6, on the reasoning that 11 cm is past any accuracy this data has. True of the
 * elevation, and no longer true of the position: the walk finishes on a centimetre lattice so it
 * can land on a raster cell's centre rather than on the interpolation between four of them, and
 * rounding the link to 11 cm would move it back off.
 */
const trim = (text: string) => (text.includes('.') ? text.replace(/\.?0+$/, '') : text)

const coord = (v: number) => trim(v.toFixed(7))

/**
 * How coarsely the viewport rectangle may be written, as a fraction of its own smaller side.
 *
 * The rectangle exists to put the recipient over the same ground at about the same zoom, so its
 * precision only has to be fine relative to itself: a metre matters for a hundred-metre view and is
 * absurd for a county. 1% of the smaller side is imperceptible on reopening -- roughly six pixels
 * on a 600-pixel window -- and drops a link over a whole region from five decimals to two.
 *
 * The smaller side rather than the larger, so a long thin rectangle is not coarsened past
 * recognition across its narrow axis.
 */
const BBOX_TOLERANCE = 0.01

/**
 * The viewport rectangle, rounded outward to a precision suited to its size.
 *
 * Outward rather than to nearest, so the stored rectangle always contains the real one. Rounding to
 * nearest would let each share-reopen-reshare cycle crop a sliver off, and the view a link restores
 * is already a superset of what was asked for -- growing slightly is harmless, shrinking repeatedly
 * is not.
 */
function bboxText(bbox: [number, number, number, number]): string {
  const [south, west, north, east] = bbox
  const side = Math.min(north - south, east - west)
  const wanted = side > 0 ? Math.ceil(-Math.log10(side * BBOX_TOLERANCE)) : 5
  const digits = Math.min(5, Math.max(2, wanted))
  const step = 10 ** -digits
  /**
   * Rounding outward, with a nudge for the division that gets there.
   *
   * `52.1977 / 1e-5` is 5219769.999999999, so a bare floor would round a coordinate already sitting
   * exactly on the grid *down* a whole step -- and the round trip through a link would drift by one
   * digit every time. The nudge is relative to the magnitude, so it survives coordinates of any
   * size, and it is twelve orders below the value: microns of latitude.
   */
  const snap = (v: number, toward: (n: number) => number) => {
    const scaled = v / step
    const eps = Math.max(Math.abs(scaled), 1) * 1e-12
    return toward(scaled + (toward === Math.floor ? eps : -eps)) * step
  }
  const out = [
    snap(south, Math.floor),
    snap(west, Math.floor),
    snap(north, Math.ceil),
    snap(east, Math.ceil),
  ]
  return out.map((v) => trim(v.toFixed(digits))).join(',')
}

function numbers(raw: string | null, count: number): number[] | null {
  if (!raw) return null
  const parts = raw.split(',').map(Number)
  if (parts.length !== count || parts.some((v) => !Number.isFinite(v))) return null
  return parts
}

function point(raw: string | null): LatLon | null {
  const n = numbers(raw, 2)
  if (!n) return null
  const [lat, lon] = n as [number, number]
  if (Math.abs(lat) > 90 || Math.abs(lon) > 180) return null
  return { lat, lon }
}

/** `0` turns a layer off. Anything else, including an absent parameter, leaves it on. */
const toggle = (raw: string | null): boolean | null => (raw === null ? null : raw !== '0')

/** A comma-separated subset of the anchor classes. Unrecognised names are ignored. */
function kinds(raw: string | null): LineKind[] | null {
  if (raw === null) return null
  const wanted = raw.split(',')
  const out = LINE_KINDS.filter((k) => wanted.includes(k))
  // An empty list is a real setting -- it means show no lines -- but a parameter naming nothing
  // recognisable is a broken link, and falling back to the default beats an empty map.
  return out.length || raw === '' ? out : null
}

export function parseUrl(search: string): UrlState {
  const q = new URLSearchParams(search)
  const at = numbers(q.get('at'), 4)
  const rig = numbers(q.get('rig'), 2)
  const sag = numbers(q.get('sag'), 1)
  const map = numbers(q.get('map'), 1)
  const filters: Partial<Filters> = {}
  for (const [field, param] of Object.entries(FILTER_PARAMS) as [keyof Filters, string][]) {
    const v = numbers(q.get(param), 1)
    if (v) filters[field] = v[0]!
  }
  return {
    ...EMPTY,
    bbox: at ? (at as [number, number, number, number]) : null,
    line: {
      a: point(q.get('a')),
      b: point(q.get('b')),
      rig: rig ? { a: rig[0]!, b: rig[1]! } : null,
      sag: sag ? sag[0]! : null,
    },
    name: q.get('name'),
    basemapMix: map ? map[0]! : null,
    showLines: toggle(q.get('lines')),
    showHotspots: toggle(q.get('spots')),
    showAreas: toggle(q.get('areas')),
    full: toggle(q.get('full')),
    brandenburg: q.get('brandenburg') === 'nationwide' ? 'nationwide' : null,
    kinds: kinds(q.get('kinds')),
    filters,
  }
}

export function toSearch(s: UrlState): string {
  const q = new URLSearchParams()
  if (s.bbox) q.set('at', bboxText(s.bbox))
  const { a, b, rig, sag } = s.line
  if (a) q.set('a', `${coord(a.lat)},${coord(a.lon)}`)
  if (b) q.set('b', `${coord(b.lat)},${coord(b.lon)}`)
  if (rig) q.set('rig', `${rig.a.toFixed(2)},${rig.b.toFixed(2)}`)
  if (sag !== null) q.set('sag', sag.toFixed(1))
  if (s.name) q.set('name', s.name)
  if (s.basemapMix !== null) q.set('map', s.basemapMix.toFixed(1))
  if (s.showLines === false) q.set('lines', '0')
  if (s.showHotspots === false) q.set('spots', '0')
  if (s.showAreas === true) q.set('areas', '1')
  if (s.full === true) q.set('full', '1')
  if (s.brandenburg) q.set('brandenburg', s.brandenburg)
  if (s.kinds) q.set('kinds', s.kinds.join(','))
  for (const [field, param] of Object.entries(FILTER_PARAMS) as [keyof Filters, string][]) {
    const v = s.filters[field]
    if (v !== undefined) q.set(param, String(Math.round(v * 100) / 100))
  }
  return q.toString()
}

/** The value, or null when it is exactly the default -- which is what keeps it out of the URL. */
export const changed = <T,>(value: T, fallback: T): T | null =>
  value === fallback ? null : value

/** Only the sliders that have been moved, ready to serialise. */
export function movedFilters(current: Filters): Partial<Filters> {
  const out: Partial<Filters> = {}
  for (const field of Object.keys(FILTER_DEFAULTS) as (keyof Filters)[]) {
    if (current[field] !== FILTER_DEFAULTS[field]) out[field] = current[field]
  }
  return out
}
