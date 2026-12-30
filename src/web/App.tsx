import { useEffect, useMemo, useRef, useState } from 'react'
import { LINE_KINDS, byKind } from '../shared/types.js'
import type { Pos } from '../shared/grid.js'
import type {
  ByKind,
  Candidate,
  DatasetMeta,
  LineKind,
  Params,
} from '../shared/types.js'
import { VIEWER_PROFILE, measuredHalfWidth, unpackProfile } from '../shared/profile.js'
import { chunkAt, chunkBounds, chunkName, parseChunk } from '../pipeline/chunks.js'
import { DEFAULT_PARAMS } from '../pipeline/params.js'
import type { FoundLine } from '../shared/foundLines.js'
import { overviewOf } from '../shared/overview.js'
import { DEV_MODE } from './devMode.js'
import { heatOf, passes } from './heat.js'
import { FilterChips, Layer, type ActiveFilter } from './LayerSwitch.js'
import { MapView } from './MapView.js'
import { BASEMAPS, LINES_FROM, MINE_COLOR, MIX_MAX, scoreColor } from './mapStyle.js'
import { defaultFallDepthPct } from './rig.js'
import { NO_LINE, place, spanGeometry, tooLong, type CustomPoints, type LatLon, type LineSpec } from './planPoints.js'
import { useSpots } from './useSpots.js'
import { loadLibrary, spotFromHash, type Spot, type SpotLine } from './spots.js'
import { SpotsPanel, type Lit } from './SpotsPanel.js'
import { SecretToggle } from './SecretToggle.js'
import type { SavedDrawn } from './MapView.js'
import { toUtm33 } from '../shared/geo.js'
import { PLANNED_ID, planLine, type PlannedLine, type RigHeights } from '../shared/plan.js'
import {
  DRAG_LOOKAHEAD, ensureTerrain, fetchingWindows, groundSampler, onBuilding, onWindowActivity,
  roofs, assumedRoofAlong, canopyAlong, earthMovedAlong, surfaceSampler, type Canopy,
} from './terrain.js'
import { stateInView } from './coverage.js'
import { inGermany } from './ground.js'
import { sourceFor } from './sources.js'
import { coverAlong, coverFailed, ensureCover, onCoverChange, roadsFor, water } from './landcover.js'

import { Details } from './Details.js'
import type { WingSample } from './ProfileChart.js'
import { Guide } from './Guide.js'
import { useGuide } from './useGuide.js'
import { fitHeader } from './headerFit.js'
import { ShareButton } from './ShareButton.js'
import { useRemembered } from './remembered.js'
import { watchLocation, type Fix } from './locate.js'
import { PlaceSearch } from './PlaceSearch.js'
import { touches, type Bbox } from './inView.js'
import { failureText, report } from './report.js'
import { FallDepthSlider } from './FallDepth.js'
import { RangeSlider, Slider } from './Slider.js'
import { landAround, mayCross } from './patch3d.js'
import { squaresInView, useNationwide } from './foundSquares.js'
import { changed, FILTER_DEFAULTS, KINDS_DEFAULT, movedFilters, parseUrl, toSearch, type SearchName } from './urlState.js'
import { optimizeFrame, scanMargin, startingSpacing } from './optimize.js'
import { emitProbes } from './probeOverlay.js'

/**
 * The tightest sag a line may be measured at, in per cent of span.
 *
 * A planned line is measured from the terrain on the spot, so it can be measured at any sag. Only
 * the found lines are bound to the sag the dataset was generated at -- see `visible`.
 */
const SAG_MIN_PCT = 1

/**
 * The fall depth a line starts at until someone sets one: a leash fall of the rig its span is
 * commonly walked on, from the rig calculator. Without a span yet, a mid-length line's.
 */
const fallDepthFor = (a: LatLon | null, b: LatLon | null) =>
  defaultFallDepthPct(a && b ? spanGeometry(a, b).length : 150)

/** How far from the middle of the open line another line of its spot may be and still share its 3D view. */
const COMPANION_REACH = 500

/** How long the button keeps offering a wider search after a run ends. */
const OFFER_MS = 2000

/** How far past each anchor the profile shows terrain, and at how many samples. */
const WING_FRACTION = 0.02
const WING_POINTS = 20
import { toWgs84 } from '../shared/geo.js'

/**
 * What is known about what stands along the corridor a line of this span is measured over.
 *
 * One expression, used both to tell the reader and to tell `planLine`, so the banner and the
 * figures cannot end up disagreeing about whether anything was known about what is standing here.
 * The corridor is the one the measurement actually reads -- see `measuredHalfWidth` -- rather than
 * the wider one the drag prefetches.
 */
const canopyOver = (a: Pos, b: Pos, length: number, p: Params): Canopy =>
  canopyAlong(a, b, measuredHalfWidth(length, p))

/** What each anchor class actually means for the trip, which the word alone does not say. */
const KIND_HELP: Record<LineKind, string> = {
  natural: 'Both ends on the ground. Walk in and rig.',
  urban: 'At least one end on a roof. Needs access to the building and permission to rig off it.',
}

const boxOf = (points: LatLon[]): Bbox => {
  const lats = points.map((p) => p.lat)
  const lons = points.map((p) => p.lon)
  return [Math.min(...lats), Math.min(...lons), Math.max(...lats), Math.max(...lons)]
}

const utmOf = (p: LatLon): Pos => {
  const [e, n] = toUtm33(p.lat, p.lon)
  return { e, n }
}

/** The open spot's other lines in the 3D view: the open one's colour, paler. */
const SPOT_COLOR = '#fda4af'

const NO_SQUARES: ReadonlySet<string> = new Set()

const SEARCH_HELP: Record<SearchName, string> = {
  survey: "The first search, on Brandenburg's own survey data: measured trees, and roofs as anchors",
  nationwide: 'The search that covers every state: estimated trees, and buildings only as obstacles',
}

const roughly = (count: number) => Number(count.toPrecision(2)).toLocaleString()

/** A button's label while what it counts is still on the wire. */
const Spinner = ({ label }: { label: string }) => (
  <>
    <i className="spin" />
    {label}
  </>
)

/**
 * A label and what it shrinks to when the header runs out of room.
 *
 * Both are rendered and one is hidden, rather than measuring the header and choosing: the widths
 * involved are known at design time, and a resize observer to pick between two strings would be a
 * layout dependency where a media query is enough. See `.full` and `.abbr` in styles.css.
 */
const Label = ({ full, short }: { full: string; short: string }) => (
  <>
    <span className="full">{full}</span>
    <span className="abbr">{short}</span>
  </>
)

export function App() {
  // Read once. The URL is an input at startup and an output thereafter; treating it as live state
  // both ways is how a URL writer and a URL reader start feeding each other.
  const [initial] = useState(() => parseUrl(window.location.search))
  const [sharedSpot] = useState(() => spotFromHash(window.location.hash))
  const header = useRef<HTMLElement>(null)
  // Measured once the row is in the document, and re-applied on every resize thereafter.
  useEffect(() => (header.current ? fitHeader(header.current) : undefined), [])
  /**
   * The run, and the lines it found, fetched separately because they are wanted at different times.
   *
   * meta.json is forty kilobytes and settles the filter panel, the map's outlines and every
   * parameter the planner measures with; candidates.json is three megabytes of lines and settles
   * only what is drawn. Waiting for the second to use the first is the whole reason for the split.
   */
  const [meta, setMeta] = useState<DatasetMeta | null>(null)
  const [lines, setLines] = useState<ByKind<Candidate[]> | null>(null)
  const [error, setError] = useState<string | null>(null)
  // Each slider starts where the link put it, or at the value where it filters nothing.
  const filter = <K extends keyof typeof FILTER_DEFAULTS>(field: K) =>
    initial.filters[field] ?? FILTER_DEFAULTS[field]
  const [minScore, setMinScore] = useState(filter('minScore'))
  const [minLength, setMinLength] = useState(filter('minLength'))
  const [maxLength, setMaxLength] = useState(filter('maxLength'))
  const [minExposure, setMinExposure] = useState(filter('minExposure'))
  const [maxCanopy, setMaxCanopy] = useState(filter('maxCanopy'))
  const [maxOffLevel, setMaxOffLevel] = useState(filter('maxOffLevel'))
  const [minSag, setMinSag] = useState(filter('minSag'))
  /**
   * Whether the planned line's panel is open.
   *
   * There is one line that can be open, and it is always the planned one: picking a found line
   * places the planned line's two points on its anchors. A link with both points opens on it.
   */
  const [bbox, setBbox] = useState(initial.bbox)
  // Google's map zoom is the same web-mercator scale MapLibre uses, so it transfers directly.
  // Zero until the map reports its own, so that nothing is fetched for a view nobody sees yet.
  const [zoom, setZoom] = useState(0)
  // OSM by default: paths, roads and place names orient you before you know where you are looking.
  const [basemapMix, setBasemapMix] = useState(
    Math.min(MIX_MAX, Math.max(0, initial.basemapMix ?? MIX_MAX)),
  )
  const [showFound, setShowFound] = useState(initial.showFound ?? true)
  /** Not in the URL: which of one's own lines are out of the way says nothing to anyone else. */
  const [showMine, setShowMine] = useRemembered('highline-finder.show-mine', true)
  const [brandenburg, setBrandenburg] = useState<SearchName>(initial.brandenburg ?? 'survey')
  const [kinds, setKinds] = useState<ReadonlySet<LineKind>>(new Set(initial.kinds ?? KINDS_DEFAULT))
  // Closed by default: the control column is 288 px, which is most of a phone screen, and someone
  // arriving has a map to look at before they have anything to filter.
  const [showFilters, setShowFilters] = useRemembered('highline-finder.filters-open', false)
  /**
   * Whether elevation is still arriving, so a gap in the profile can be told apart from a hole the
   * survey does not fill. Driven by the events terrain.ts already emits for the map overlay rather
   * than by a second count kept alongside the fetches.
   */
  const [fetchingElevation, setFetchingElevation] = useState(false)
  useEffect(() => {
    let queued = 0
    const off = onWindowActivity((e) => {
      setFetchingElevation(fetchingWindows())
      if (e.state === 'loading') return
      /**
       * One redraw a frame, however many windows land together.
       *
       * Bumping per window is the point -- a line is drawn again as each piece of it arrives
       * instead of staying blank until the last one does -- but the profile is rebuilt from
       * scratch each time, four thousand stations of it, and a prefetch resolving thirty windows
       * at once would rebuild it thirty times in as many milliseconds for the same picture.
       */
      if (queued) return
      queued = requestAnimationFrame(() => {
        queued = 0
        setTerrainVersion((v) => v + 1)
      })
    })
    // A child's effects run before this one, so the 3D view's first fetches were already announced.
    setFetchingElevation(fetchingWindows())
    return () => {
      off()
      if (queued) cancelAnimationFrame(queued)
    }
  }, [])

  /**
   * The kept lines, and the spot being worked in. The planner's line is always that spot's active
   * line: a switch of line comes in through `loadLine`, and every change goes back out through the
   * sync below.
   */
  const spots = useSpots({ line: initial.line, name: initial.name, spot: sharedSpot }, (l) => loadLine(l))
  const [line, setLine] = useState<LineSpec>(() =>
    spots.active ? { a: spots.active.a, b: spots.active.b, rig: spots.active.rig, sag: spots.active.sag } : initial.line,
  )
  const loadLine = (l: LineSpec | null) => {
    setOptimizing(false)
    setPlacing(null)
    setLine(l ? { a: l.a, b: l.b, rig: l.rig, sag: l.sag } : NO_LINE)
  }
  useEffect(() => spots.sync(line), [line])
  /** The card is the open line: there is one exactly when a line is open, and closing it closes the line. */
  const open = !!line.a && !!line.b
  const [spotsOpen, setSpotsOpen] = useRemembered('highline-finder.spotsopen', false)
  // A spot of one line is called by the spot's name, and so is a link to its line.
  const single = spots.spot?.lines.length === 1 ? spots.spot : null
  const activeName = (single && spots.active ? single.name : spots.active?.name) ?? (spots.open.kind === 'found' ? spots.open.name : null)
  const ownName = activeName || null
  const [saving, setSaving] = useState(false)
  const [lit, setLit] = useState<Lit | null>(null)
  const [focus, setFocus] = useState<{ bbox: [number, number, number, number]; key: number } | null>(null)
  const focusOn = (s: Spot) => {
    setFocus({ bbox: boxOf(s.lines.flatMap((l) => [l.a, l.b])), key: Date.now() })
  }
  useEffect(() => {
    if (sharedSpot && !initial.bbox && spots.spot) focusOn(spots.spot)
  }, [])
  // Opening a line of a spot shows the spot, which is where its lines are named and kept.
  const openSpotId = spots.spot?.id ?? null
  useEffect(() => {
    if (openSpotId) setSpotsOpen(true)
  }, [openSpotId])
  /** Which line of the open spot is the planner's, and so not drawn among the kept ones. */
  const openIndex = spots.open.kind === 'spot' || spots.open.kind === 'shared' ? spots.open.line : null
  /** Every kept line but the open one: the saved spots', a shared spot's and the draft. */
  const kept = useMemo(() => {
    const o = spots.open
    const openId = o.kind === 'spot' ? o.spot : o.kind === 'shared' ? 'shared' : null
    const groups: [string, SavedDrawn['kind'], SpotLine[]][] = [
      ...spots.lib.spots.map((s): [string, SavedDrawn['kind'], SpotLine[]] => [s.id, 'saved', s.lines]),
      ...(spots.shared ? [['shared', 'shared', spots.shared.lines] as [string, SavedDrawn['kind'], SpotLine[]]] : []),
      ...(spots.lib.draft && o.kind !== 'draft' ? [['draft', 'draft', [spots.lib.draft]] as [string, SavedDrawn['kind'], SpotLine[]]] : []),
    ]
    return groups.flatMap(([spot, kind, lines]) =>
      lines.flatMap((l, line) => (spot === openId && line === openIndex ? [] : [{ spot, line, kind, l, working: spot === openId }])),
    )
  }, [spots.lib, spots.shared, spots.open, openIndex])
  /** While one's own lines are hidden, the open spot's and the one pointed at in the list still show. */
  const savedDrawn: SavedDrawn[] = useMemo(
    () =>
      kept.map(({ spot, line, kind, l, working }) => ({
        spot, line, kind, a: l.a, b: l.b, working, lit: lit?.spot === spot && (lit.line === null || lit.line === line),
      })).filter((s) => showMine || s.kind === 'shared' || s.working || s.lit),
    [kept, lit, showMine],
  )
  const mineCount = spots.lib.spots.reduce((n, s) => n + s.lines.length, 0) + (spots.lib.draft ? 1 : 0)
  /**
   * Whether there has ever been a line of one's own here, before which nothing about them is shown.
   *
   * Ever, and not now: deleting the last one must leave undo in reach, and with only secret spots
   * left the top bar must neither lose the way to them nor give away that they exist.
   */
  const [keepsLines, setKeepsLines] = useRemembered('highline-finder.keeps-lines', loadLibrary().spots.length > 0)
  useEffect(() => {
    if (mineCount && !keepsLines) setKeepsLines(true)
  }, [mineCount, keepsLines])
  /** Opens a kept line, or with no line a whole spot, from the map or the 3D view. */
  const openSaved = (spot: string, i: number | null) => {
    if (spots.holding) return
    if (spot === 'draft') return spots.openDraft()
    if (i !== null) return spot === 'shared' ? spots.openShared(i) : spots.openLine(spot, i)
    const whole = spot === 'shared' ? spots.shared : spots.lib.spots.find((s) => s.id === spot)
    if (!whole) return
    if (spot === 'shared') spots.openShared(null)
    else spots.openSpot(spot)
    // Here and not left to the effect that follows the open spot: the map fits the spot into the
    // room the panel leaves, so the panel has to be there in the same render.
    setSpotsOpen(true)
    focusOn(whole)
  }
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== 'z') return
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return
      e.preventDefault()
      if (e.shiftKey) spots.redo()
      else spots.undo()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })
  // null means "as level and as high as the ground allows", the same choice the search makes.
  const [optimizing, setOptimizing] = useState(false)
  /**
   * Which point the next click on the map places, while the "plan a line" button is being followed.
   *
   * The context menu does the same, and nobody finds a context menu without being told -- on a
   * phone not even then. On a map whose only use is placing two points, the way to place them has
   * to be on screen.
   */
  const [placing, setPlacing] = useState<'a' | 'b' | null>(null)
  /**
   * Reach of the run in progress, and the reach the button is offering next.
   *
   * The offer is the whole feature. One click asks "is there something better right here"; while a
   * run's offer still stands, clicking again doubles the reach, so spamming the button is a person
   * saying "look much further" without needing a second control to say it with. Let the offer lapse
   * and the next click is careful again.
   */
  const [reach, setReach] = useState(1)
  const [offer, setOffer] = useState<number | null>(null)
  // Bumped when a terrain fetch actually delivers something new, which is what re-measurement
  // depends on. Keeping it a counter rather than storing the measurement means the planned line is
  // computed, not held in state, so no effect has to write it.
  const [terrainVersion, setTerrainVersion] = useState(0)
  // The same idea for land cover: bumped when an OSM block delivers a corridor that was missing,
  // which is what makes the planned line re-measure against the roads it just learned of.
  const [coverVersion, setCoverVersion] = useState(0)
  /** Why the elevation for the planned line could not be had, or null while it can. */
  const [terrainFailed, setTerrainFailed] = useState<string | null>(null)
  /** Whether the pointer is on the lines count, which is the cue to make them easy to spot. */
  const [emphasiseLines, setEmphasiseLines] = useState(false)
  /** Whether the open line fills the window. In the URL, so a link can be sent from that view. */
  const [full, setFull] = useState(initial.full ?? false)
  // Which guide this reader gets: the one for the view they are actually in. `full` can be set
  // without a line to be full of, so both have to hold.
  const guide = useGuide(full && open ? 'line' : 'map')
  /**
   * Following the device, and the last position it gave.
   *
   * A failure switches the toggle back off rather than latching, so pressing it again is a retry --
   * the one thing MapLibre's own control will not do once a prompt has been refused.
   */
  /**
   * Remembered, because it is a choice about the workspace rather than about the map -- the same
   * reason the guide and the filter panel are, and the same reason it is not in the URL: a shared
   * link should not switch on the recipient's location.
   *
   * Restoring it re-prompts where permission was never granted, and that is the honest behaviour:
   * the effect below switches the toggle back off on refusal, so a remembered "on" that the browser
   * declines costs one prompt and lands in the same place as never having asked.
   */
  const [locating, setLocating] = useRemembered('highline-finder.locating', false)
  const [fix, setFix] = useState<Fix | null>(null)
  const [locateError, setLocateError] = useState<string | null>(null)

  useEffect(() => {
    if (!locating) return setFix(null)
    setLocateError(null)
    return watchLocation(setFix, (why) => {
      setLocateError(why)
      setLocating(false)
    })
  }, [locating])
  const load = <T,>(file: string) =>
    fetch(`${import.meta.env.BASE_URL}${file}`).then((r) =>
      r.ok ? (r.json() as Promise<T>) : Promise.reject(new Error(`HTTP ${r.status}`)),
    )

  useEffect(() => {
    if (!DEV_MODE) return
    load<DatasetMeta>('meta.json')
      .then((m) => {
        // A file from an older pipeline would otherwise fail deep inside rendering, which reads as
        // a broken app rather than as stale output.
        if (!m?.regions?.length) throw new Error('no regions in it — re-run `npm run pipeline`')
        setMeta(m)
      })
      .catch((e: unknown) => {
        report('loading meta.json, which describes the run', e)
        setError(failureText(e))
      })
  }, [])

  /**
   * What every line is measured with. The dataset's own in dev mode, so a picked line is measured
   * the way the search measured it; the current defaults otherwise, with no file to wait for.
   */
  const params: Params | null = DEV_MODE ? (meta?.params ?? null) : DEFAULT_PARAMS
  const sagDefault = params ? fallDepthFor(line.a, line.b) : null
  const sagPct = sagDefault === null ? line.sag : Math.max(SAG_MIN_PCT, line.sag ?? sagDefault)
  const setSagPct = (pct: number) => setLine((l) => ({ ...l, sag: changed(pct, sagDefault) }))
  /**
   * Where a line's own fall depth starts: at the filter's. A found line stays tied to it, and either
   * slider moves both; a draft or kept line goes its own way from there.
   */
  const startSag = (filterPct: number) => (DEV_MODE && filterPct > FILTER_DEFAULTS.minSag ? filterPct : null)
  const foundOpen = DEV_MODE && spots.open.kind === 'found'
  const filterSag = (pct: number) => {
    setMinSag(pct)
    if (foundOpen) setLine((l) => ({ ...l, sag: startSag(pct) }))
  }
  const setRig = (r: RigHeights | null) => {
    if (spots.editable) setLine((l) => ({ ...l, rig: r }))
  }

  useEffect(() => {
    if (!DEV_MODE) return
    load<{ lines: ByKind<Candidate[]> }>('candidates.json')
      .then((d) => {
        if (!d?.lines?.natural) throw new Error('no lines in it — re-run `npm run pipeline`')
        setLines(d.lines)
      })
      .catch((e: unknown) => {
        report('loading candidates.json, which is every line found', e)
        setError(failureText(e))
      })
  }, [])

  /** The squares the survey search covered, which show either its lines or the nationwide ones. */
  const surveyed = useMemo(
    () => meta && new Set(meta.regions.flatMap((r) => {
      const own = r.owns25833
      return own ? [chunkName(chunkAt(own.minE, own.minN))] : []
    })),
    [meta],
  )
  const hiddenSquares = brandenburg === 'survey' ? surveyed : NO_SQUARES
  /** The full view shows the ground round the line, wherever the map behind it was left. */
  const aroundLine = full && line.a && line.b && !tooLong(line) ? boxOf([line.a, line.b]) : null
  const nationwide = useNationwide(DEV_MODE, aroundLine ?? bbox, aroundLine ? LINES_FROM : zoom, hiddenSquares)
  const searchedGround = useMemo(
    () => meta && [
      ...meta.regions,
      ...(nationwide.index?.searched ?? []).map((name) => ({ owns25833: chunkBounds(parseChunk(name)) })),
    ],
    [meta, nationwide.index],
  )

  /**
   * The survey search's three stored lists with the kind each list implies written back onto its
   * lines, and the nationwide lines around the view.
   */
  const surveyLines = useMemo(
    () => (lines ? LINE_KINDS.flatMap((kind) => lines[kind].map((c): FoundLine => ({ ...c, kind }))) : []),
    [lines],
  )
  const found = useMemo(
    () => (brandenburg === 'survey' ? [...surveyLines, ...nationwide.lines] : nationwide.lines),
    [brandenburg, surveyLines, nationwide.lines],
  )

  const filters = useMemo(
    () => ({ minScore, minLength, maxLength, minExposure, maxCanopy, maxOffLevel, minSag }),
    [minScore, minLength, maxLength, minExposure, maxCanopy, maxOffLevel, minSag],
  )
  const surveyOverview = useMemo(
    () => (lines ? LINE_KINDS.flatMap((kind) => lines[kind].map((c) => overviewOf({ ...c, kind }))) : []),
    [lines],
  )
  const overview = useMemo(() => {
    const elsewhere = [...(nationwide.overview ?? [])]
      .flatMap(([name, held]) => (!hiddenSquares || hiddenSquares.has(name) ? [] : held))
    return brandenburg === 'survey' ? [...surveyOverview, ...elsewhere] : elsewhere
  }, [nationwide.overview, hiddenSquares, brandenburg, surveyOverview])
  const heat = useMemo(
    () => (showFound ? heatOf(overview.filter((l) => passes(l, kinds, filters))) : []),
    [showFound, overview, kinds, filters],
  )

  /** Null for a line too long to measure as well, so that nothing is fetched for it. */
  const customUtm = useMemo(() => {
    if (!line.a || !line.b || tooLong(line)) return null
    const [ae, an] = toUtm33(line.a.lat, line.a.lon)
    const [be, bn] = toUtm33(line.b.lat, line.b.lon)
    return { a: { e: ae, n: an }, b: { e: be, n: bn } }
  }, [line.a, line.b])

  // The only job of this effect is fetching. It deliberately does not compute or store the
  // measurement: an effect that writes what another effect reads is how this file previously
  // managed to feed itself.
  useEffect(() => {
    if (!customUtm || !params) return
    let stale = false
    // This effect runs on every move, so the line supplies itself as it goes. The optimiser is the
    // one thing that cannot work that way -- see wanderMargin.
    const span = Math.hypot(customUtm.b.e - customUtm.a.e, customUtm.b.n - customUtm.a.n)
    const { a, b } = customUtm
    // The corridor, plus a small halo at each anchor. The corridor is what the measurement reads;
    // the halo is what stops a drag stuttering, since an anchor whose own ground has not landed has
    // no attachment height and produces no line at all rather than a partial one. See
    // DRAG_LOOKAHEAD.
    Promise.all([
      ensureTerrain(a, b, measuredHalfWidth(span, params)),
      ensureTerrain(a, a, DRAG_LOOKAHEAD),
      ensureTerrain(b, b, DRAG_LOOKAHEAD),
    ])
      .then(() => {
        // No version bump here: every window announces its own arrival, and the subscription above
        // is what turns that into a redraw. Waiting for the whole set is exactly what kept a chart
        // blank while most of its ground was already in hand.
        if (!stale) setTerrainFailed(null)
      })
      .catch((e: unknown) => {
        report('fetching elevation for the planned line', e)
        if (!stale) setTerrainFailed(failureText(e))
      })
    return () => {
      stale = true
    }
  }, [customUtm, params])

  /**
   * The layers a planned line is measured against, beyond the two elevation rasters.
   *
   * Roads are null until the corridor's blocks have been read, and null is not "no roads" -- it is
   * "not yet known". `roadState` reports which of the three it is, so the panel never presents an
   * unchecked line as a valid one. Failure now means only one thing: the blocks ship with the app,
   * so a block the index lists and the server will not serve is a broken deployment.
   */
  const scene = useMemo(() => {
    void coverVersion
    return { roofs, roads: customUtm ? roadsFor(customUtm.a, customUtm.b) : null, water }
  }, [customUtm, coverVersion])

  const roadState: 'ok' | 'loading' | 'failed' =
    !customUtm || scene.roads ? 'ok' : coverFailed(customUtm.a, customUtm.b) ? 'failed' : 'loading'

  /**
   * The planned line, measured by the same code the search uses.
   *
   * Derived rather than stored, so dragging an anchor cannot start a render loop: the two anchor
   * positions and the sag setting fully determine it, and `terrainVersion` only changes when a
   * fetch delivers a window that was genuinely missing.
   */
  const planned: PlannedLine | null = useMemo(() => {
    if (!params || !customUtm || sagPct === null) return null
    void terrainVersion
    return planLine(
      customUtm.a,
      customUtm.b,
      groundSampler,
      surfaceSampler,
      sagPct / 100,
      // The viewer's resolution, like the selected line's. The optimiser calls planLine too and
      // deliberately does not get this: it evaluates dozens of positions a step, and it is choosing
      // where to put an anchor rather than reporting what is under one.
      { ...params, ...VIEWER_PROFILE },
      line.rig,
      scene,
      // A dragged anchor crosses into ground still being fetched constantly, and a chart of most of
      // the line beats a spinner over all of it. What is missing comes back as a count and the panel
      // says so -- see PlannedLine.unmeasured.
      {
        tolerateGaps: true,
        canopyKnown:
          canopyOver(
            customUtm.a,
            customUtm.b,
            Math.hypot(customUtm.b.e - customUtm.a.e, customUtm.b.n - customUtm.a.n),
            params,
          ) !== 'none',
      },
    )
  }, [params, customUtm, sagPct, terrainVersion, line.rig, scene])

  /**
   * The kept lines that can share the 3D view with this one, each measured like it: the spot's own,
   * which the view is widened to take in, and any other that may cross its ground.
   *
   * Keyed on those lines alone, so dragging the active one does not measure them all again.
   */
  const companionKey = JSON.stringify(kept.map(({ spot, line, l }) => [spot, line, l.a, l.b, l.rig, l.sag]))
  const { nearbyLines, land } = useMemo(() => {
    if (!customUtm) return { nearbyLines: [], land: null }
    const mid = { e: (customUtm.a.e + customUtm.b.e) / 2, n: (customUtm.a.n + customUtm.b.n) / 2 }
    const all = kept.filter(({ l }) => !tooLong(l)).map(({ spot, line, l, working }) => ({ spot, line, a: utmOf(l.a), b: utmOf(l.b), rig: l.rig, sag: l.sag, working }))
    const ofSpot = all.filter((c) => c.working && [c.a, c.b].every((p) => Math.hypot(p.e - mid.e, p.n - mid.n) <= COMPANION_REACH))
    const land = landAround(customUtm.a, customUtm.b, ofSpot.flatMap((c) => [c.a, c.b]))
    return { nearbyLines: [...ofSpot, ...all.filter((c) => !c.working && !land.rough && mayCross(land, c.a, c.b))], land }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [companionKey, customUtm && Math.round(customUtm.a.e / 50), customUtm && Math.round(customUtm.a.n / 50)])
  const companionLines = useMemo(
    () => nearbyLines.filter((c) => showMine || c.spot === 'shared' || c.working),
    [nearbyLines, showMine],
  )
  useEffect(() => {
    if (!params) return
    for (const c of companionLines) {
      const span = Math.hypot(c.b.e - c.a.e, c.b.n - c.a.n)
      ensureTerrain(c.a, c.b, measuredHalfWidth(span, params)).catch((e: unknown) =>
        report('fetching elevation for the kept lines near this one', e),
      )
    }
  }, [companionLines, params])
  const companions = useMemo(() => {
    if (!params) return []
    void terrainVersion
    return companionLines.flatMap((c) => {
      const span = Math.hypot(c.b.e - c.a.e, c.b.n - c.a.n)
      const sag = Math.max(SAG_MIN_PCT, c.sag ?? defaultFallDepthPct(span)) / 100
      const measured = planLine(c.a, c.b, groundSampler, surfaceSampler, sag, params, c.rig, { roofs, water }, {
        tolerateGaps: true,
      })
      if (!measured) return []
      const m = measured.candidate
      return [{
        spot: c.spot, line: c.line, a: c.a, b: c.b,
        kind: c.working ? 'spot' as const : 'saved' as const, color: c.working ? SPOT_COLOR : MINE_COLOR,
        anchorA: m.a.anchor, anchorB: m.b.anchor, sagRatio: m.length > 0 ? m.sag / m.length : 0,
        noFall: measured.noFall.map((z): [number, number] => [z.from / m.length, z.to / m.length]),
      }]
    })
  }, [companionLines, params, terrainVersion])

  /**
   * A placed line with no measurement yet. The details panel renders regardless, blank and with a
   * placeholder chart, so placing a line always produces the panel it is going to fill.
   */
  const planPending = open && !planned

  /** Adopts a new pair of planned points. */
  const commit = (next: CustomPoints & Partial<LineSpec>) => {
    // Any hand movement ends an optimisation: it is descending from a point the user has left.
    setOptimizing(false)
    const complete = !!next.a && !!next.b
    setLine((l) => ({ ...l, ...next, rig: complete ? (next.rig === undefined ? l.rig : next.rig) : null }))
  }

  /**
   * What a click on the map asks for: a found line, the planned line, or neither.
   *
   * A found line is not selected as itself. Its two anchors become the planned line's, with the
   * rig heights the search chose, so it is measured live like any other and every control in the
   * panel works on it without first having to turn it into something else.
   */
  const select = (id: string | null) => {
    if (spots.holding) return
    if (id === null) return clearCustom()
    if (id === PLANNED_ID) return
    const found = visible.find((c) => c.id === id)
    if (!found) return
    const rigged = Number.isFinite(found.a.aFrame) && Number.isFinite(found.b.aFrame)
    // Picking is looking: it changes no kept line, the draft line included.
    spots.viewFound()
    commit({
      a: { lat: found.a.lat, lon: found.a.lon },
      b: { lat: found.b.lat, lon: found.b.lon },
      rig: rigged ? { a: found.a.aFrame, b: found.b.aFrame } : null,
      sag: startSag(minSag),
    })
  }

  /** Turns one anchor class on or off. All three off is a legitimate setting: no lines. */
  const toggleKind = (kind: LineKind) =>
    setKinds((cur) => {
      const next = new Set(cur)
      if (!next.delete(kind)) next.add(kind)
      return next
    })

  /**
   * One step of the button's placement: A starts a new line, B finishes it and opens it. The line
   * already on the map survives until the first tap, so changing your mind costs nothing.
   */
  const placeNext = (at: LatLon) => {
    if (placing === 'a') {
      spots.beginNewLine()
      commit({ a: at, b: null, sag: startSag(minSag) })
      setPlacing('b')
    } else {
      commit({ a: line.a, b: at })
      setPlacing(null)
    }
  }

  /** Places one end of the planned line. */
  const setCustomPoint = (which: 'a' | 'b', at: LatLon | null) => {
    if (spots.editable) return commit(place(line, which, at))
    spots.beginNewLine()
    commit({ a: which === 'a' ? at : null, b: which === 'b' ? at : null, sag: startSag(minSag) })
  }

  // One call, not two setCustomPoint calls: both would read the same pre-update `custom`, so the
  // second would put the first end back.
  const clearCustom = () => {
    if (spots.holding) return
    commit({ a: null, b: null })
    spots.close()
  }

  const saveButton = (
    <button className="keep" onClick={() => { setSpotsOpen(true); setSaving(true); setShowMine(true) }} title="Keep this line, on its own or with others nearby">
      save
    </button>
  )
  const editButton = (label: string, title: string) => (
    <button className="keep" data-edit="true" onClick={() => spots.edit(line)} title={title}>{label}</button>
  )
  /** The card's buttons for keeping and changing the line, which depend on where it lives. */
  const placeButtons = (() => {
    const o = spots.open
    if (o.kind === 'draft') {
      return (
        <>
          {saveButton}
          <button className="keep" data-saved="true" onClick={spots.discardDraft} title="Throw this draft line away (undo brings it back)">
            discard
          </button>
        </>
      )
    }
    if (o.kind === 'found') {
      return (
        <>
          {saveButton}
          {spots.lib.draft
            ? editButton('edit (replaces draft)', 'Move its anchors and rig: it becomes your draft line, in place of the one you have (undo brings that back)')
            : editButton('edit', 'Move its anchors and rig: it becomes your draft line')}
        </>
      )
    }
    if (o.kind !== 'spot') return null
    return (
      <>
        {o.editing ? (
          <button className="keep" data-edit="true" onClick={spots.done} title="Stop editing; the line is saved as it is">
            done editing
          </button>
        ) : (
          editButton('edit', 'Move its anchors and rig; every change is saved as you make it')
        )}
      </>
    )
  })()
  /** Dragging an anchor handle. */
  const moveAnchor = (which: 'a' | 'b', at: LatLon) => {
    if (spots.editable) commit(place(line, which, at))
  }

  /**
   * Swaps which end is called A.
   *
   * The line does not move: the profile is read from the other end, the chart's left becomes its
   * right and the bearing turns through 180 degrees. Worth a button because which end is A decides
   * how the whole view is laid out, and there is no other way to choose it -- on a picked line it
   * was decided by whichever anchor the search happened to reach first. Rig heights go with their
   * ends.
   */
  const flipAnchors = () => {
    if (!line.a || !line.b || !spots.editable) return
    commit({ a: line.b, b: line.a, rig: line.rig && { a: line.rig.b, b: line.rig.a } })
  }

  /**
   * The sag is a filter like the others: every line knows the loosest one it still clears the
   * terrain at. Below the one the dataset was generated at, it hides nothing.
   */
  const visible = useMemo(() => {
    return found.filter((c) => passes(c, kinds, filters)).sort((a, b) => b.score - a.score)
  }, [found, kinds, filters])

  /** The found lines that may cross the ground of the 3D view, without the open one. */
  const foundNearby = useMemo(() => {
    if (!showFound || !full || !customUtm || !land || land.rough) return []
    const { centre: { e, n }, halfSide } = land
    const box = boxOf([-halfSide, halfSide].flatMap((x) => [-halfSide, halfSide].map((y) => toWgs84(e + x, n + y))))
    const near = (p: Pos, q: Pos) => Math.hypot(p.e - q.e, p.n - q.n) < 1
    return visible.filter((c) => touches(box, c.a, c.b)).flatMap((c) => {
      const [a, b] = [utmOf(c.a), utmOf(c.b)]
      const isOpen = (near(a, customUtm.a) && near(b, customUtm.b)) || (near(a, customUtm.b) && near(b, customUtm.a))
      return isOpen || !mayCross(land, a, b) ? [] : [{ id: c.id, a, b, rigA: c.a.aFrame || 0, rigB: c.b.aFrame || 0, score: c.score }]
    })
  }, [showFound, full, customUtm, land, visible])
  useEffect(() => {
    for (const p of foundNearby.flatMap((c) => [c.a, c.b])) {
      ensureTerrain(p, p, 1).catch((e: unknown) => report('fetching elevation for the found lines near this one', e))
    }
  }, [foundNearby])
  /** Not measured, only hung over the ground: there can be two hundred of them. */
  const foundCompanions = useMemo(() => {
    void terrainVersion
    return foundNearby.flatMap(({ id, a, b, rigA, rigB, score }) => {
      const anchorA = groundSampler.sample(a.e, a.n) + rigA
      const anchorB = groundSampler.sample(b.e, b.n) + rigB
      if (Number.isNaN(anchorA + anchorB)) return []
      return [{
        id, a, b, anchorA, anchorB, kind: 'found' as const, color: scoreColor(score), noFall: [],
        sagRatio: Math.max(SAG_MIN_PCT, startSag(minSag) ?? defaultFallDepthPct(Math.hypot(b.e - a.e, b.n - a.n))) / 100,
      }]
    })
  }, [foundNearby, terrainVersion, minSag])
  const companions3d = [...companions, ...foundCompanions]

  /**
   * How many lines are on screen. Not out of how many: outside Brandenburg only the lines around the
   * view are ever loaded.
   */
  const view = bbox as Bbox | null
  const linesHere = useMemo(
    () => (view ? visible.filter((c) => touches(view, c.a, c.b)).length : visible.length),
    [view, visible],
  )
  /** The same while only the heat is drawn, and rough, because some of what it is drawn from stands for others. */
  const aboutLinesHere = useMemo(
    () => (view ? heat.filter((s) => touches(view, s, s)) : heat).reduce((sum, s) => sum + s.lines, 0),
    [view, heat],
  )
  /**
   * Whether the view has left the ground everything is known about.
   *
   * In dev mode that is the searched ground. Panning off it is not an error and nothing stops it --
   * the basemap keeps working, so the map looks fine and is simply empty, which reads as "this tool
   * found nothing in my town" rather than "this tool has never looked at my town". Measured against
   * the areas actually searched rather than a rectangle round the state, so it is the honest
   * boundary: overlap even one of them and there was a search here.
   *
   * Without the search there is nothing to have left but the surface model: a line placed by hand
   * is measured anywhere a survey reaches, and what changes is only whether trees are known about.
   */
  const offMap = useMemo(() => {
    if (!view) return null
    if (DEV_MODE) {
      if (!surveyed || !nationwide.index) return null
      const searched = new Set(nationwide.index.searched)
      if (squaresInView(view).some((name) => searched.has(name) || surveyed.has(name))) return null
    }
    // Two different nothings. Ground the search never covered can still be measured by hand, and
    // saying only "nothing here" would send someone away from a tool that would have answered them.
    const [e, n] = toUtm33((view[0] + view[2]) / 2, (view[1] + view[3]) / 2)
    // What will be measured here, said before the measurement rather than after it. The
    // tiers the guide's coverage map draws are the same question, and the guide is shut by the
    // time anyone has panned this far.
    if (!inGermany(e, n)) {
      return stateInView('Germany', view) ? null : { where: 'nothing' as const, surface: false }
    }
    const surface = !!sourceFor(e, n)
    if (!DEV_MODE && surface) return null
    return { where: 'plannable' as const, surface }
  }, [view, surveyed, nationwide.index])

  // The planned line is exempt from every filter and from the validity gate, by design.
  const selected = open ? (planned?.candidate ?? null) : null
  const noFallShown = useMemo(
    () => (selected && planned ? planned.noFall.map((z): [number, number] => [z.from / selected.length, z.to / selected.length]) : []),
    [selected, planned],
  )

  /**
   * The optimiser, run as an animation rather than to completion.
   *
   * The loop reads the live positions from a ref instead of taking `line` as a dependency: an
   * effect that both reads and writes the same state is how this file previously managed to feed
   * itself, and here it would do so sixty times a second rather than once.
   */
  const lineRef = useRef(line)
  lineRef.current = line

  /** Ends a run, however it ended, and puts the next reach up on the button. */
  const endRun = () => {
    setOptimizing(false)
    setOffer(reach * 2)
  }

  useEffect(() => {
    if (offer === null) return
    const timer = setTimeout(() => setOffer(null), OFFER_MS)
    return () => clearTimeout(timer)
  }, [offer])

  useEffect(() => {
    if (!optimizing || !params || sagPct === null || !customUtm) return
    const origin = customUtm
    let timer: ReturnType<typeof setTimeout>
    let stopped = false
    // Carried across ticks. Restarting it each frame would spend the frame re-walking the halving
    // ladder from a metre back down to a centimetre instead of moving the line -- see optimizeFrame.
    let spacing = startingSpacing(reach)

    const tick = async () => {
      if (stopped) return
      const live = lineRef.current
      if (!live.a || !live.b) return endRun()
      const [ae, an] = toUtm33(live.a.lat, live.a.lon)
      const [be, bn] = toUtm33(live.b.lat, live.b.lon)
      // Collected for the frame and handed over in one go, so the overlay rewrites its source once
      // per frame rather than once per measurement.
      const probes: number[] = []
      let advance
      try {
        advance = await optimizeFrame(
          { a: { e: ae, n: an }, b: { e: be, n: bn } },
          {
            origin,
            ground: groundSampler,
            surface: surfaceSampler,
            sagRatio: sagPct / 100,
            params,
            rig: line.rig,
            scene,
            reach,
            onProbe: (e, n) => probes.push(e, n),
            // One honeycomb, around wherever the walk has got to, before every scan it makes.
            // Nothing is fetched for ground the line never reaches, and a step that stays inside
            // the window it started in -- almost all of them -- asks for nothing.
            ensure: (plan, at) =>
              ensureTerrain(
                plan.a,
                plan.b,
                scanMargin(Math.hypot(plan.b.e - plan.a.e, plan.b.n - plan.a.n), at, params),
              ),
          },
          spacing,
        )
      } catch (e: unknown) {
        report('fetching elevation for the optimiser to walk over', e)
        if (stopped) return
        setTerrainFailed(failureText(e))
        return endRun()
      }
      if (stopped) return
      emitProbes(probes)
      if (!advance) return endRun()
      spacing = advance.spacing
      const { plan } = advance
      setLine((l) => ({ ...l, a: toWgs84(plan.a.e, plan.a.n), b: toWgs84(plan.b.e, plan.b.n) }))
      timer = setTimeout(() => void tick(), 100)
    }

    timer = setTimeout(() => void tick(), 0)
    return () => {
      stopped = true
      clearTimeout(timer)
    }
    // customUtm is read once, as the origin the wander is measured from, so it is deliberately not
    // a dependency -- otherwise every step would restart the run and reset that origin. `reach` is
    // set in the same click that starts the run, so it is already current when this effect runs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [optimizing, params, sagPct, line.rig])

  const shownProfile = useMemo(() => {
    if (!selected?.profile || sagPct === null || !params) return null
    return unpackProfile(
      selected.profile,
      selected.length,
      selected.a.anchor,
      selected.b.anchor,
      sagPct / 100,
      params,
    )
  }, [selected, sagPct, params])

  /**
   * Ground a little way past each anchor, for the chart to draw behind the span.
   *
   * A profile that stops dead at the anchor says nothing about what that anchor is standing on the
   * edge of, and whether the ground falls away past it or carries on flat is most of what tells a
   * cliff top from a field. Read from the same samplers everything else uses, so it costs no fetch:
   * the band already loaded for measuring the line reaches this far past its ends.
   *
   * Samples over ground nobody has covered are dropped rather than guessed, so a wing simply stops
   * where the survey does.
   */
  const wings = useMemo(() => {
    const c = selected
    if (!c || !(c.length > 0)) return null
    const margin = c.length * WING_FRACTION
    const [de, dn] = [(c.b.e - c.a.e) / c.length, (c.b.n - c.a.n) / c.length]
    const at = (d: number) => ({ e: c.a.e + de * d, n: c.a.n + dn * d })
    const arm = (from: number, to: number) => {
      // Buildings and water from the same reader the measured stretch uses, over the wing's own two
      // ends, so the two halves of the chart cannot disagree about what is a building.
      const cover = coverAlong(at(from), at(to), WING_POINTS + 1)
      const out: WingSample[] = []
      for (let i = 0; i <= WING_POINTS; i++) {
        const d = from + ((to - from) * i) / WING_POINTS
        const { e, n } = at(d)
        const ground = groundSampler.sample(e, n)
        if (Number.isNaN(ground)) continue
        const surface = surfaceSampler.sample(e, n)
        out.push({
          d,
          ground,
          surface: Number.isNaN(surface) ? ground : surface,
          kind: cover.kind[i]!,
          bare: cover.bare[i]!,
        })
      }
      return out
    }
    const before = arm(-margin, 0)
    const after = arm(c.length, c.length + margin)
    // No margin at all rather than an empty strip: the chart's width is worth more than a gesture
    // toward ground that was never measured.
    if (before.length < 2 && after.length < 2) return null
    return { before, after, margin }
  }, [selected, terrainVersion, coverVersion])

  const shownEnds = useMemo(
    () =>
      selected && { a: { e: selected.a.e, n: selected.a.n }, b: { e: selected.b.e, n: selected.b.n } },
    [selected],
  )

  /**
   * Whether the canopy figures for this line were measured, estimated, or describe bare earth.
   *
   * Where no survey's surface model can be read the canopy map's estimate stands in, and where that
   * fails too the surface is the terrain, so every figure stays finite. Either is fine as long as it
   * is said out loud.
   */
  const canopy = useMemo(
    (): Canopy =>
      !shownEnds || !params
        ? 'measured'
        : canopyOver(shownEnds.a, shownEnds.b, selected!.length, params),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [shownEnds, params, terrainVersion],
  )
  const assumedRoof = useMemo(
    () => !!shownEnds && assumedRoofAlong(shownEnds.a, shownEnds.b),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [shownEnds, terrainVersion],
  )
  const earthMoved = useMemo(
    () => !!shownEnds && earthMovedAlong(shownEnds.a, shownEnds.b),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [shownEnds, terrainVersion],
  )

  /**
   * Land cover along whatever line is on screen: water for the chart to draw, and roads for the
   * planner to hold the line to.
   *
   * Debounced, because dragging an anchor moves the line many times a second and each new block is a
   * request. Buildings need no equivalent -- they arrive with the elevation, since they
   * are part of the measurement rather than an annotation on it.
   *
   * One fetch serves both, because the shown line is always the planned one.
   */
  useEffect(() => {
    if (!shownEnds) return
    const timer = setTimeout(() => {
      ensureCover(shownEnds.a, shownEnds.b).catch((e: unknown) =>
        report('loading roads and water along the shown line', e),
      )
    }, 300)
    return () => clearTimeout(timer)
  }, [shownEnds])

  /**
   * Everything measured against roads and water is rebuilt whenever any of it lands.
   *
   * Not on the corridor fetch above resolving: the 3D view asks for the square around the line, so
   * whichever of the two asked second was told nothing had arrived and this never fired. The
   * profile then kept the clearance it was built with -- three metres over what the chart was by
   * then drawing as a lake.
   */
  useEffect(() => onCoverChange(() => setCoverVersion((v) => v + 1)), [])

  const cover = useMemo(() => {
    if (!shownEnds || !shownProfile) return null
    void coverVersion
    void terrainVersion
    return coverAlong(shownEnds.a, shownEnds.b, shownProfile.length)
  }, [shownEnds, shownProfile, coverVersion, terrainVersion])

  /** Which ends stand on a roof rather than on the ground, so the panel can say so. */
  const onRoof = useMemo(
    () =>
      shownEnds && {
        a: onBuilding(shownEnds.a.e, shownEnds.a.n),
        b: onBuilding(shownEnds.b.e, shownEnds.b.n),
      },
    [shownEnds],
  )

  /**
   * The URL, rewritten in place as the view changes.
   *
   * The dataset's controls are written only in dev mode. Outside it they cannot be changed, and a
   * link from a dev session would otherwise carry its filters through every reshare.
   */
  const search = useMemo(
    () =>
      toSearch({
        bbox,
        line,
        name: ownName,
        basemapMix: changed(basemapMix, MIX_MAX),
        full: changed(full, false),
        ...(DEV_MODE
          ? {
              showFound: changed(showFound, true),
              brandenburg: changed(brandenburg, 'survey'),
              kinds: [...kinds].join() === KINDS_DEFAULT.join() ? null : LINE_KINDS.filter((k) => kinds.has(k)),
              filters: movedFilters(filters),
            }
          : { showFound: null, brandenburg: null, kinds: null, filters: {} }),
      }),
    [
      bbox, line, ownName, basemapMix, showFound, brandenburg, full, kinds, filters,
    ],
  )

  /**
   * A secret spot's anchors never reach the address bar, where they would stay in the browser's
   * history and its suggestions. Its links are built on demand instead, and say what they carry.
   */
  const secretOpen = spots.open.kind === 'spot' && !!spots.spot?.secret
  const lineUrl = () => `${location.origin}${location.pathname}${search ? `?${search}` : ''}`
  useEffect(() => {
    // replaceState, not pushState: panning the map should not fill the back button.
    history.replaceState(null, '', search && !secretOpen ? `?${search}` : window.location.pathname)
  }, [search, secretOpen])

  if (error) return <div className="loading">Failed to load the dataset &mdash; {error}</div>

  /**
   * Everything below tolerates there being no dataset yet, and that is the point.
   *
   * candidates.json is three megabytes over the wire, and in dev mode the whole page used to be one
   * `Loading…` in the corner until it landed. Nothing about the map needs it: the basemaps, the
   * borders, the terrain probe and placing a line by hand all work on their own, so they are on
   * screen within a frame and the found lines drop in on top when they arrive. Every readout that
   * genuinely does depend on the file says so by omitting its figure rather than by blocking.
   */
  const nationwideCount = Object.entries(nationwide.index?.squares ?? {})
    .reduce((n, [name, held]) => (hiddenSquares?.has(name) ? n : n + held), 0)
  const lineCounts = byKind((kind) =>
    (brandenburg === 'survey' ? (meta?.lineCounts[kind] ?? 0) : 0) + (kind === 'natural' ? nationwideCount : 0))
  /**
   * Where each slider's track ends. Null until meta.json has landed, which is nearly at once.
   *
   * Every end comes out of the metadata rather than off the lines: the pipeline already knows the
   * longest line it found and writes the figure down, so the panel is fitted to the dataset without
   * having to hold it. That is what lets the filters work while the lines are still arriving.
   */
  const bounds =
    meta
      ? {
          sagFloor: meta.params.sagRatio * 100,
          maxScore: Math.max(meta.ranges.score, nationwide.index?.ranges.score ?? 0),
          minLen: Math.floor(meta.params.minLength),
          maxLen: Math.max(meta.ranges.length, nationwide.index?.ranges.length ?? 0),
          maxExp: Math.max(meta.ranges.exposure, nationwide.index?.ranges.exposure ?? 0),
          // The pipeline already caps offlevel, so the slider only needs to reach that cap.
          offLevelCap: Math.ceil(meta.params.maxOffLevelRatio * 100 * 10) / 10,
        }
      : null

  /** What is narrowing the map further than it is by default. */
  const moved = movedFilters(filters)
  const activeFilters: ActiveFilter[] = [
    ...(!kinds.has('natural')
      ? [{ label: kinds.size ? 'urban only' : 'no anchors allowed', clear: () => setKinds(new Set(KINDS_DEFAULT)) }]
      : []),
    ...([
      ['minScore', (v) => `score ≥ ${v}`, setMinScore],
      ['minLength', (v) => `≥ ${v} m long`, setMinLength],
      ['maxLength', (v) => `≤ ${v} m long`, setMaxLength],
      ['minExposure', (v) => `≥ ${v} m air`, setMinExposure],
      ['maxCanopy', (v) => `≤ ${v} % blocked`, setMaxCanopy],
      ['maxOffLevel', (v) => `≤ ${v} % offlevel`, setMaxOffLevel],
      ['minSag', (v) => `fall depth ${v} %`, filterSag],
    ] satisfies [keyof typeof FILTER_DEFAULTS, (v: number) => string, (v: number) => void][]).flatMap(([field, label, set]) => {
      const v = moved[field]
      return v === undefined ? [] : [{ label: label(v), clear: () => set(FILTER_DEFAULTS[field]) }]
    }),
  ]

  return (
    <>
      <header ref={header}>
        {(keepsLines || spots.shared || spotsOpen) && (
          <button
            className="spotsbtn"
            data-active={spotsOpen || undefined}
            onClick={() => setSpotsOpen(!spotsOpen)}
            title="Lines you have kept"
          >
            ☰ <Label full={`My lines${mineCount ? ` (${mineCount})` : ''}`} short="Mine" />
          </button>
        )}
        <img className="logo" src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" />
        <h1><Label full="Highline Finder" short="HF" /></h1>
        {bbox && (
          <a
            className="external gm"
            href={`https://www.google.com/maps/@${((bbox[0] + bbox[2]) / 2).toFixed(6)},${(
              (bbox[1] + bbox[3]) / 2
            ).toFixed(6)},${zoom.toFixed(2)}z/data=!3m1!1e3`}
            target="_blank"
            rel="noreferrer"
            title="Open this view in Google Maps satellite imagery"
          >
            <Label full="Google Maps ↗" short="GM ↗" />
          </a>
        )}
        <span className="spacer" />
        <a
          className="external gh"
          href="https://github.com/ErikBrendel/highline-finder"
          target="_blank"
          rel="noreferrer"
          title="Source code, and how the search works"
        >
          <Label full="GitHub ↗" short="GH ↗" />
        </a>
        {keepsLines && <SecretToggle secrets={spots.secrets} className="spotsbtn" />}
        <ShareButton className="share" url={lineUrl} secret={secretOpen} />
        <button
          className="guidebtn"
          onClick={guide.show}
          title="What this is, where the data comes from, and how to use it"
          aria-label="About Highline Finder"
        >
          i
        </button>
      </header>

      <div className="layout">
        {spotsOpen && (
          <SpotsPanel
            spots={spots}
            line={line}
            lineUrl={lineUrl}
            centre={bbox && { lat: (bbox[0] + bbox[2]) / 2, lon: (bbox[1] + bbox[3]) / 2 }}
            saving={saving}
            onSaving={setSaving}
            onLit={setLit}
            onFocus={focusOn}
            onClose={() => {
              setSpotsOpen(false)
              setSaving(false)
            }}
          />
        )}
        <div className="mapwrap">
          <div className="controls">
          <PlaceSearch onPick={(place) => setFocus({ bbox: place.bbox, key: Date.now() })} />
          <div className="basemaps">
            <input
              type="range"
              min={0}
              max={MIX_MAX}
              step={0.1}
              value={basemapMix}
              aria-label="basemap blend"
              onChange={(e) => setBasemapMix(Number(e.target.value))}
            />
            <div className="ticks">
              {BASEMAPS.map((b, i) => (
                <button
                  key={b.id}
                  data-active={Math.abs(basemapMix - i) < 0.05}
                  onClick={() => setBasemapMix(i)}
                >
                  {b.label}
                </button>
              ))}
            </div>
          </div>

          {(mineCount > 0 || DEV_MODE) && (
            <div className="layers">
              {mineCount > 0 && (
                <Layer name="My lines" note={mineCount} on={showMine} onToggle={setShowMine} data-mine />
              )}
              {DEV_MODE && (
                // Pointing at the count is the natural gesture when hunting for the lines it
                // counts, so it is also what swells them. Focus as well as hover, for a keyboard.
                <Layer
                  name="Found lines"
                  note={
                    !showFound ? ''
                    : zoom < LINES_FROM ? (
                      nationwide.overview ? `~${roughly(aboutLinesHere)} here`
                      : !nationwide.error && <Spinner label="loading" />
                    )
                    : !lines || nationwide.loading ? <Spinner label="loading" />
                    : `${linesHere.toLocaleString()} here`
                  }
                  on={showFound}
                  onToggle={setShowFound}
                  onPointerEnter={() => setEmphasiseLines(true)}
                  onPointerLeave={() => setEmphasiseLines(false)}
                  onFocus={() => setEmphasiseLines(true)}
                  onBlur={() => setEmphasiseLines(false)}
                >
                  {showFound && (
                    <button className="more" aria-expanded={showFilters} onClick={() => setShowFilters(!showFilters)}>
                      filters
                      {activeFilters.length > 0 && <span className="count">{activeFilters.length}</span>}
                      <i aria-hidden="true" />
                    </button>
                  )}
                </Layer>
              )}
              {DEV_MODE && showFound && !showFilters && activeFilters.length > 0 && <FilterChips active={activeFilters} />}
            </div>
          )}
          {DEV_MODE && showFound && showFilters && !bounds && (
            <div className="filters">
              <div className="note" style={{ marginBottom: 0 }}>
                Every range here is fitted to the dataset &mdash; the longest line in it, the sag it
                was generated at &mdash; so the filters arrive with it.
              </div>
            </div>
          )}

          {DEV_MODE && showFound && showFilters && meta && bounds && (
            <div className="filters">
              <h2>
                Rigging
                {activeFilters.length > 0 && (
                  <button onClick={() => activeFilters.forEach((f) => f.clear())}>reset all</button>
                )}
              </h2>
              <FallDepthSlider
                value={minSag || bounds.sagFloor}
                min={SAG_MIN_PCT}
                lengthM={null}
                onChange={filterSag}
              />
              <div className="note">
                Hides the found lines that would not clear the terrain at this depth, and draws the
                others at it. Up to {bounds.sagFloor.toFixed(1)} % nothing is hidden: every found line clears that.
              </div>

              <h2 style={{ marginTop: 14 }}>Anchors</h2>
              <div className="kinds">
                {LINE_KINDS.map((kind) => (
                  <button
                    key={kind}
                    data-active={kinds.has(kind)}
                    onClick={() => toggleKind(kind)}
                    title={KIND_HELP[kind]}
                  >
                    <b>{kind}</b>
                    <span>{lineCounts[kind].toLocaleString()}</span>
                  </button>
                ))}
              </div>
              <div className="note">
                By what the two ends stand on, not by what is around them &mdash; a ground line
                threading between two houses is still natural.
              </div>

              <h2 style={{ marginTop: 14 }}>Filters</h2>
              <Slider label="Min score" value={Math.min(minScore, bounds.maxScore)} min={0} max={bounds.maxScore} step={1} unit="" onChange={setMinScore} />
              {/* Logarithmic, because the search spans a decade and the short end is where the
                  choices are: half the dataset is under 150 m, which is a fifth of a linear track.
                  The floor is the shortest line the pipeline will report rather than zero, both
                  because a ratio needs a positive end and because nothing exists below it. */}
              <RangeSlider
                label="Length"
                from={minLength}
                to={Math.min(maxLength, bounds.maxLen)}
                min={bounds.minLen}
                max={bounds.maxLen}
                step={10}
                unit=" m"
                log
                onChange={(from, to) => {
                  // At either end of the track the filter stops filtering rather than pinning
                  // itself to a number that came from whichever dataset happened to be loaded.
                  setMinLength(from <= bounds.minLen ? 0 : from)
                  setMaxLength(to >= bounds.maxLen ? Infinity : to)
                }}
              />
              <Slider label="Min exposure (air below)" value={minExposure} min={0} max={bounds.maxExp} step={1} unit=" m" onChange={setMinExposure} />
              <Slider label="Max canopy blocked" value={maxCanopy} min={0} max={100} step={1} unit=" %" onChange={setMaxCanopy} />
              <Slider
                label="Max offlevel"
                value={Math.min(maxOffLevel, bounds.offLevelCap)}
                min={0}
                max={bounds.offLevelCap}
                step={0.1}
                unit=" % of span"
                // At the top of the track the filter stops filtering, the way Length does at either
                // end. The track's ceiling is the cap the pipeline already applied, so a thumb
                // parked there is asking for every line there is -- and holding 3 rather than the
                // default kept it in the link and in the count of what is being narrowed, both of
                // which said something was being filtered out when nothing was.
                onChange={(v) =>
                  setMaxOffLevel(v >= bounds.offLevelCap ? FILTER_DEFAULTS.maxOffLevel : v)
                }
              />
              <div className="note">
                Terrain clearance is enforced; canopy is only scored. A line with a high
                &ldquo;blocked&rdquo; figure runs through the trees and is not walkable as-is.
              </div>

              <div className="searches" role="group" aria-label="Whose lines Brandenburg shows">
                <span>Brandenburg:</span>
                {(['survey', 'nationwide'] as const).map((name) => (
                  <button
                    key={name}
                    data-active={brandenburg === name}
                    onClick={() => setBrandenburg(name)}
                    title={SEARCH_HELP[name]}
                  >
                    {name}
                  </button>
                ))}
              </div>
            </div>
          )}
          {nationwide.error !== null && (
            <div className="togglenote">nationwide lines: {failureText(nationwide.error)}</div>
          )}
          {locateError && <div className="togglenote">{locateError}</div>}

          <button
            className="planbtn"
            data-active={placing !== null}
            data-editing={spots.holding || undefined}
            onClick={() => {
              if (placing) return setPlacing(null)
              if (spots.holding) return spots.done()
              setPlacing('a')
            }}
            title={
              placing ? 'Stop placing'
              : spots.holding ? 'Stop editing this line; it is saved as it is'
              : spots.lib.draft ? 'Place two anchors for a new draft line; the first one replaces the draft line you have (undo brings it back)'
              : 'Place two anchors on the map'
            }
          >
            {placing
              ? `Tap the map for point ${placing.toUpperCase()} — cancel`
              : spots.holding
                ? 'Done editing'
                : spots.lib.draft
                  ? 'Plan a new line (replaces draft)'
                  : 'Plan a line'}
          </button>

        </div>

          <MapView
            meta={meta}
            params={params}
            visible={visible}
            emphasiseLines={emphasiseLines}
            open={open}
            basemapMix={basemapMix}
            heat={heat}
            showUrban={showFound && kinds.has('urban')}
            initialBbox={initial.bbox}
            fix={fix}
            locating={locating}
            onLocate={setLocating}
            custom={line}
            noFall={noFallShown}
            mine={spots.open.kind === 'spot' || spots.open.kind === 'draft'}
            editable={spots.editable}
            canClear={!spots.holding}
            showLines={showFound}
            onSelect={select}
            placing={placing}
            onPlace={placeNext}
            onSetCustom={setCustomPoint}
            onClearCustom={clearCustom}
            onMoveAnchor={moveAnchor}
            saved={savedDrawn}
            onOpenSaved={openSaved}
            focus={focus}
            onViewport={(b, z) => {
              setBbox(b)
              setZoom(z)
            }}
          />

          {offMap && (
            <div className="offmap" data-where={offMap.where}>
              {offMap.where === 'plannable' ? (
                <>
                  {DEV_MODE && (
                    <>
                      No lines were searched here yet.
                      You can still <b>right-click to place two anchors</b> and have a line measured
                      against the survey for this ground.{' '}
                    </>
                  )}
                  {offMap.surface ? (
                    <>Ground and canopy are both read here.</>
                  ) : (
                    <>
                      <b>Canopy estimated here:</b> the trees come from a satellite canopy map that
                      can be metres off, and buildings are as high as OpenStreetMap says.
                    </>
                  )}
                </>
              ) : (
                <>
                  Nothing to measure here. Every height this tool reads comes from a German state
                  survey, so outside Germany there is nothing to fetch. Zoom out to find your
                  way back.
                </>
              )}
            </div>
          )}

          {(selected || planPending) && params && (
            <Details
              c={selected}
              profile={shownProfile}
              wings={wings}
              cover={cover}
              params={params}
              roadState={roadState}
              onRoof={onRoof}
              optimizing={optimizing}
              offer={offer}
              onOptimize={() => {
                if (optimizing) return endRun()
                setReach(offer ?? 1)
                setOffer(null)
                setOptimizing(true)
              }}
              planned={planned}
              at={line.a && line.b ? { a: line.a, b: line.b } : null}
              tooLong={tooLong(line)}
              failed={terrainFailed}
              fetching={fetchingElevation}
              canopy={canopy}
              assumedRoof={assumedRoof}
              earthMoved={earthMoved}
              sag={sagPct !== null ? { pct: sagPct, floor: SAG_MIN_PCT } : null}
              onSag={foundOpen ? filterSag : setSagPct}
              full={full}
              onFull={setFull}
              onMoveAnchor={moveAnchor}
              onFlip={flipAnchors}
              guideOpen={guide.open}
              rig={line.rig}
              onRig={setRig}
              companions={companions3d}
              onCompanion={(i) => {
                const c = companions3d[i]
                if (!c) return
                if ('id' in c) select(c.id)
                else openSaved(c.spot, c.line)
              }}
              lineSwitches={land && !land.rough && (mineCount > 0 || DEV_MODE) && (
                <>
                  {mineCount > 0 && (
                    <Layer
                      name="My lines"
                      note={showMine && `${nearbyLines.filter((c) => !c.working && c.spot !== 'shared').length} more here`}
                      on={showMine}
                      onToggle={setShowMine}
                      data-mine
                    />
                  )}
                  {DEV_MODE && (
                    <Layer
                      name="Found lines"
                      note={showFound && (nationwide.loading ? <Spinner label="loading" /> : `${foundNearby.length.toLocaleString()} here`)}
                      on={showFound}
                      onToggle={setShowFound}
                    />
                  )}
                </>
              )}
              editable={spots.editable}
              holding={spots.holding}
              keep={placeButtons}
              onClose={clearCustom}
            />
          )}
        </div>
      </div>

      {guide.open && (
        <Guide
          kind={full && open ? 'line' : 'map'}
          onClose={guide.close}
          searched={searchedGround}
          onOpenMine={() => setSpotsOpen(true)}
        />
      )}
    </>
  )
}
