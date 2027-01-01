import { useEffect, useMemo, useRef, useState } from 'react'
import type { Pos } from '../shared/grid.js'
import { VIEWER_PROFILE, measuredHalfWidth, unpackProfile } from '../shared/profile.js'
import { DEFAULT_PARAMS as params } from '../pipeline/params.js'
import { FullViewButton, Failure } from './buttons.js'
import { heatOf, passes } from './heat.js'
import { FilterChips, Layer, type ActiveFilter } from './LayerSwitch.js'
import { CARD_SHARE, MapView, type Focus } from './MapView.js'
import { FOUND_COLOR, LINES_FROM, MINE_COLOR, MIX_DEFAULT, MIX_MAX, PROTECTED_FROM, PUBLIC_COLOR, basemapNames } from './mapStyle.js'
import { NO_LINE, place, SAG_MIN_PCT, tooLong, type CustomPoints, type LatLon, type LineSpec } from './planPoints.js'
import { useSpots } from './useSpots.js'
import { loadLibrary, spotFromHash, type ExportFile, type Spot, type SpotLine } from './spots.js'
import { PUBLIC_SPOTS } from './publicSpots.js'
import { PublicPanel } from './PublicPanel.js'
import type { Lit } from './spotLists.js'
import { SpotsPanel } from './SpotsPanel.js'
import { UnsavedBanner } from './UnsavedBanner.js'
import { SecretToggle } from './SecretToggle.js'
import type { SavedDrawn } from './mapFeatures.js'
import { toUtm33, toWgs84 } from '../shared/geo.js'
import { PLANNED_ID, planLine, type PlannedLine, type RigHeights } from '../shared/plan.js'
import {
  DRAG_LOOKAHEAD, ensureTerrain, fetchingWindows, groundSampler, onWindowActivity, roofs, surfaceSampler,
} from './terrain.js'
import { MEASURABLE, stateInView } from './coverage.js'
import { abroad, measurable } from './ground.js'
import { grouped, t } from './i18n.js'
import { sourceFor } from './sources.js'
import { coverFailure, onCoverChange, roadsFor, water } from './landcover.js'

import { Details } from './Details.js'
import { Guide } from './Guide.js'
import { useGuide } from './useGuide.js'
import { useMedia } from './useMedia.js'
import { fitHeader } from './headerFit.js'
import { ShareButton } from './ShareButton.js'
import { useRemembered } from './remembered.js'
import { watchLocation, type Fix } from './locate.js'
import { PlaceSearch } from './PlaceSearch.js'
import { touches, type Bbox } from './inView.js'
import { report } from './report.js'
import { activeIn, FilterPanel } from './FilterPanel.js'
import { landAround, mayCross } from './patch3d.js'
import { useNationwide } from './foundSquares.js'
import { useUrbanLines } from './urbanLines.js'
import { useAreasInView } from './useProtectedAreas.js'
import { DEV_MODE } from './devMode.js'
import { changed, FILTER_DEFAULTS, movedFilters, parseUrl, toSearch, type Filters } from './urlState.js'
import { useOptimizer } from './useOptimizer.js'
import { canopyOver, useSurroundings } from './useSurroundings.js'

/** The fall depth a line starts at until someone sets one: the search's, so a found line opens as it was found. */
const SAG_DEFAULT_PCT = params.sagRatio * 100

/** How far from the middle of the open line another line of its spot may be for the 3D view to widen for it. */
const companionReach = (length: number) => Math.max(500, length * 0.85)

/** Where Escape belongs to the field being typed in. */
const TYPING = 'textarea, select, input:not([type=range], [type=checkbox], [type=radio])'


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

const moreHere = () => t('more here', 'weitere hier')

const PUBLIC_COUNT = PUBLIC_SPOTS.reduce((n, s) => n + s.lines.length, 0)

const roughly = (count: number) => grouped(Number(count.toPrecision(2)))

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

export function App({ arrived }: { arrived: ExportFile | null }) {
  // Read once. The URL is an input at startup and an output thereafter; treating it as live state
  // both ways is how a URL writer and a URL reader start feeding each other.
  const [initial] = useState(() => parseUrl(window.location.search))
  const [sharedSpot] = useState(() => spotFromHash(window.location.hash))
  const header = useRef<HTMLElement>(null)
  // Measured once the row is in the document, and re-applied on every resize thereafter.
  useEffect(() => (header.current ? fitHeader(header.current) : undefined), [])
  // Each slider starts where the link put it, or at the value where it filters nothing.
  const [filters, setFilters] = useState<Filters>({ ...FILTER_DEFAULTS, ...initial.filters })
  const setFilter = (to: Partial<Filters>) => setFilters((f) => ({ ...f, ...to }))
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
    Math.min(MIX_MAX, Math.max(0, initial.basemapMix ?? MIX_DEFAULT)),
  )
  /** Off for someone sent a line or a spot: that is what they came for, not what else lies around it. */
  const [showFound, setShowFound] = useState(initial.showFound ?? !(sharedSpot || (initial.line.a && initial.line.b)))
  /** The same switch in the 3D view of a public line. It starts off for each spot, whatever the map shows. */
  const [foundByPublic, setFoundByPublic] = useState(false)
  /** Not in the URL: which of one's own lines are out of the way says nothing to anyone else. */
  const [showMine, setShowMine] = useRemembered('highline-finder.show-mine', true)
  const [showPublic, setShowPublic] = useRemembered('highline-finder.show-public', true)
  const [showProtected, setShowProtected] = useRemembered('highline-finder.show-protected', false)
  const shows = (kind: SavedDrawn['kind']) => kind === 'shared' || (kind === 'public' ? showPublic : showMine)
  // Closed by default: the control column is 288 px, which is most of a phone screen, and someone
  // arriving has a map to look at before they have anything to filter.
  const [showFilters, setShowFilters] = useRemembered('highline-finder.filters-open', false)
  /** The two kinds of found lines, which only developer mode can tell apart. */
  const [showNatural, setShowNatural] = useRemembered('highline-finder.natural', true)
  const [showUrban, setShowUrban] = useRemembered('highline-finder.urban', false)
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
  const spots = useSpots({ line: initial.line, name: initial.name, spot: sharedSpot }, (l, moved) => loadLine(l, moved))
  const [line, setLine] = useState<LineSpec>(() =>
    spots.active ? { a: spots.active.a, b: spots.active.b, rig: spots.active.rig, sag: spots.active.sag } : initial.line,
  )
  const loadLine = (l: LineSpec | null, moved: boolean) => {
    optimizer.stop()
    setPlacing(null)
    setLine(l ? { a: l.a, b: l.b, rig: l.rig, sag: l.sag } : NO_LINE)
    if (!moved) return
    // These belong to what was open, and end with it.
    setPicked(null)
    setSaving(false)
    optimizer.withdraw()
    setTucked(true)
  }
  useEffect(() => spots.sync(line), [line])
  /** The card is the open line: there is one exactly when a line is open, and closing it closes the line. */
  const open = !!line.a && !!line.b
  /** Which list is open beside the map while no spot is: one's own lines or the public spots. */
  const [mineOpen, setMineOpen] = useRemembered('highline-finder.spotsopen', false)
  const [publicOpen, setPublicOpen] = useState(false)
  const list = publicOpen ? 'public' : mineOpen ? 'mine' : null
  const setList = (to: typeof list) => {
    setMineOpen(to === 'mine')
    setPublicOpen(to === 'public')
  }
  const [saving, setSaving] = useState(false)
  const [arriving, setArriving] = useState(arrived)
  /** On a phone the sidebar covers the map, so an open line puts it away until it is asked for or the line is closed. */
  const [tucked, setTucked] = useState(true)
  const phone = useMedia('(max-width: 720px)')
  /** Whether the open line, or with none the open spot, fills the window. In the URL, so a link to a line can be sent from that view. */
  const [full, setFull] = useState(open && (initial.full ?? false))
  const spotLines = spots.spot?.lines.filter((l) => !tooLong(l)) ?? []
  /** The spot the full view shows as a whole. */
  const whole = full && !open && spotLines.length ? spots.spot : null
  useEffect(() => {
    if (full && !open && !whole) setFull(false)
  }, [full, open, whole])
  /** An open spot and its lines in the sidebar are one state: neither is there without the other. */
  const spotPanel = !spots.spot ? null : spots.open.kind === 'public' ? 'public' : 'mine'
  const panel = saving || arriving ? 'mine' : phone && tucked && (open || whole) ? null : spotPanel ?? list
  const closePanel = () => {
    setSaving(false)
    setArriving(null)
    if (phone && (open || whole) && spotPanel) return setTucked(true)
    setList(null)
    if (spotPanel) spots.leaveSpot()
  }
  const togglePanel = (which: 'mine' | 'public') => {
    if (panel === which) return closePanel()
    setSaving(false)
    if (spotPanel && spotPanel !== which) spots.leaveSpot()
    setList(which)
    setTucked(false)
    if (which === 'public') setShowPublic(true)
  }
  /** A line held in edit mode keeps its spot open, and so the sidebar, except where that only tucks away. */
  const panelHeld = spots.holding && !phone
  const backToList = () => {
    setList(spotPanel)
    spots.leaveSpot()
  }
  // A spot of one line is called by the spot's name, and so is a link to its line.
  const single = spots.spot?.lines.length === 1 ? spots.spot : null
  const activeName = (single && spots.active ? single.name : spots.active?.name) ?? (spots.open.kind === 'found' ? spots.open.name : null)
  const ownName = activeName || null
  const [lit, setLit] = useState<Lit | null>(null)
  const [focus, setFocus] = useState<Focus | null>(null)
  const focusOn = (s: Spot) => {
    setFocus({ bbox: boxOf(s.lines.flatMap((l) => [l.a, l.b])), key: Date.now() })
  }
  useEffect(() => {
    if (sharedSpot && !initial.bbox && spots.spot) focusOn(spots.spot)
  }, [])
  // The card covers the lower half of a phone's map, and with it, often enough, the line it is about.
  const openedLine = line.a && line.b && JSON.stringify([
    spots.open.kind,
    'spot' in spots.open && spots.open.spot,
    'line' in spots.open && spots.open.line,
    spots.open.kind === 'found' && [line.a, line.b],
  ])
  const justArrived = useRef(true)
  useEffect(() => {
    const placeless = justArrived.current && !initial.bbox && !sharedSpot
    justArrived.current = false
    if (!line.a || !line.b || !open || !(phone || placeless)) return
    setFocus({ bbox: boxOf([line.a, line.b]), key: Date.now(), covered: phone ? CARD_SHARE : 0 })
  }, [openedLine])
  /** Which line of the open spot is the planner's, and so not drawn among the kept ones. */
  const openIndex = 'line' in spots.open ? spots.open.line : null
  /** Every kept line but the open one: the public spots', the saved ones', a shared spot's and the draft. */
  const kept = useMemo(() => {
    const o = spots.open
    const openId = 'spot' in o ? o.spot : o.kind === 'shared' ? 'shared' : null
    const groups: [string, SavedDrawn['kind'], SpotLine[]][] = [
      ...PUBLIC_SPOTS.map((s): [string, SavedDrawn['kind'], SpotLine[]] => [s.id, 'public', s.lines]),
      ...spots.lib.spots.map((s): [string, SavedDrawn['kind'], SpotLine[]] => [s.id, 'saved', s.lines]),
      ...(spots.shared ? [['shared', 'shared', spots.shared.lines] as [string, SavedDrawn['kind'], SpotLine[]]] : []),
      ...(spots.lib.draft && o.kind !== 'draft' ? [['draft', 'draft', [spots.lib.draft]] as [string, SavedDrawn['kind'], SpotLine[]]] : []),
    ]
    return groups.flatMap(([spot, kind, lines]) =>
      lines.flatMap((l, line) => (spot === openId && line === openIndex ? [] : [{ spot, line, kind, l, working: spot === openId }])),
    )
  }, [spots.lib, spots.shared, spots.open, openIndex])
  /** While a kind of line is hidden, the one pointed at in the list still shows. */
  const savedDrawn: SavedDrawn[] = useMemo(
    () =>
      kept.map(({ spot, line, kind, l, working }) => ({
        spot, line, kind, a: l.a, b: l.b, working, lit: lit?.spot === spot && (lit.line === null || lit.line === line),
      })).filter((s) => shows(s.kind) || s.lit),
    [kept, lit, showMine, showPublic],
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
  // An open spot is always on the map: opening one shows its kind of line, and hiding that closes it.
  const openSpotId = spots.spot?.id ?? null
  useEffect(() => {
    setFoundByPublic(false)
    if (list && spotPanel) setList(spotPanel)
    if (spots.open.kind === 'public') setShowPublic(true)
    if (spots.open.kind === 'spot') setShowMine(true)
  }, [openSpotId])
  const toggleMine = (on: boolean) => {
    setShowMine(on)
    if (!on && (spots.open.kind === 'spot' || spots.open.kind === 'draft')) spots.leaveSpot()
  }
  const togglePublic = (on: boolean) => {
    setShowPublic(on)
    if (on) return
    if (list === 'public') setList(null)
    if (spots.open.kind === 'public') spots.leaveSpot()
  }
  const toggleFound = (on: boolean) => {
    setShowFound(on)
    if (!on && spots.open.kind === 'found' && !spots.open.linked) spots.close()
  }
  /** Opens a kept line, or with no line a whole spot, from the map or the 3D view. */
  const openSaved = (spot: string, i: number | null) => {
    if (spots.holding) return
    if (spot === 'draft') return spots.openDraft()
    const known = PUBLIC_SPOTS.find((s) => s.id === spot)
    if (known) spots.openPublic(spot, i)
    else if (spot === 'shared') spots.openShared(i)
    else spots.openSpot(spot, i)
    const whole = known ?? (spot === 'shared' ? spots.shared : spots.lib.spots.find((s) => s.id === spot))
    if (i === null && whole) focusOn(whole)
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
  /** Escape takes one step back, the topmost thing first. */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || document.querySelector('dialog[open]')) return
      if (e.target instanceof Element && e.target.matches(TYPING)) return
      if (placing) setPlacing(null)
      else if (saving) setSaving(false)
      else if (picked) setPicked(null)
      else if (full) setFull(false)
      else spots.close()
    }
    // Captured, so that a dialog closing on the same key is still there to be seen.
    window.addEventListener('keydown', onKey, { capture: true })
    return () => window.removeEventListener('keydown', onKey, { capture: true })
  })
  // null means "as level and as high as the ground allows", the same choice the search makes.
  /**
   * Which point the next click on the map places, while the "plan a line" button is being followed.
   *
   * The context menu does the same, and nobody finds a context menu without being told -- on a
   * phone not even then. On a map whose only use is placing two points, the way to place them has
   * to be on screen.
   */
  const [placing, setPlacing] = useState<'a' | 'b' | null>(null)
  // Bumped when a terrain fetch actually delivers something new, which is what re-measurement
  // depends on. Keeping it a counter rather than storing the measurement means the planned line is
  // computed, not held in state, so no effect has to write it.
  const [terrainVersion, setTerrainVersion] = useState(0)
  // The same idea for land cover: bumped when an OSM block delivers a corridor that was missing,
  // which is what makes the planned line re-measure against the roads it just learned of.
  const [coverVersion, setCoverVersion] = useState(0)
  /** Why the elevation for the planned line could not be had, or null while it can. */
  const [terrainFailed, setTerrainFailed] = useState<unknown>(null)
  /** Counted up to ask again for what the line on screen is missing. */
  const [attempt, setAttempt] = useState(0)
  /** Whether the pointer is on the lines count, which is the cue to make them easy to spot. */
  const [emphasiseLines, setEmphasiseLines] = useState(false)
  /** The anchor the 3D view looks at. */
  const [picked, setPicked] = useState<'a' | 'b' | null>(null)
  const guide = useGuide(!open)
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
  const sagPct = Math.max(SAG_MIN_PCT, line.sag ?? SAG_DEFAULT_PCT)
  const setSagPct = (pct: number) => setLine((l) => ({ ...l, sag: changed(pct, SAG_DEFAULT_PCT) }))
  /**
   * Where a line's own fall depth starts: at the filter's. A found line stays tied to it, and either
   * slider moves both; a draft or kept line goes its own way from there.
   */
  const startSag = (filterPct: number) => (filterPct > FILTER_DEFAULTS.minSag ? filterPct : null)
  const foundOpen = spots.open.kind === 'found'
  const filterSag = (pct: number) => {
    setFilter({ minSag: pct })
    if (foundOpen) setLine((l) => ({ ...l, sag: startSag(pct) }))
  }
  const setRig = (r: RigHeights | null) => {
    if (spots.editable) setLine((l) => ({ ...l, rig: r }))
  }

  /** The full view shows the ground round the line or the spot, wherever the map behind it was left. */
  const around3d = whole ? boxOf(spotLines.flatMap((l) => [l.a, l.b]))
    : full && line.a && line.b && !tooLong(line) ? boxOf([line.a, line.b]) : null
  const atPublic = spots.open.kind === 'public'
  const foundIn3d = atPublic ? foundByPublic : showFound
  const nationwide = useNationwide(showFound || foundIn3d, around3d ?? bbox, around3d ? LINES_FROM : zoom)

  const protectedAreas = useAreasInView(showProtected, bbox, zoom)
  const urban = useUrbanLines(DEV_MODE && (showFound || foundIn3d))
  const natural = !DEV_MODE || showNatural
  const withUrban = DEV_MODE && (showFound || foundIn3d) && showUrban
  const heat = useMemo(
    () => heatOf([
      ...(natural ? (nationwide.overview ?? []) : []),
      ...(withUrban ? urban.overview : []),
    ].filter((l) => passes(l, filters))),
    [nationwide.overview, urban, natural, withUrban, filters],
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
    if (!customUtm) return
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
        if (!stale) setTerrainFailed(e)
      })
    return () => {
      stale = true
    }
  }, [customUtm, attempt])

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

  const roadFailure = customUtm && !scene.roads ? coverFailure(customUtm.a, customUtm.b) : null
  const roadState = !customUtm || scene.roads ? 'ok' : roadFailure ? 'failed' : 'loading'

  /**
   * The planned line, measured by the same code the search uses.
   *
   * Derived rather than stored, so dragging an anchor cannot start a render loop: the two anchor
   * positions and the sag setting fully determine it, and `terrainVersion` only changes when a
   * fetch delivers a window that was genuinely missing.
   */
  const planned: PlannedLine | null = useMemo(() => {
    if (!customUtm) return null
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
  }, [customUtm, sagPct, terrainVersion, line.rig, scene])

  /**
   * The kept lines that can share the 3D view with this one, or are all of it when it shows a whole
   * spot, each measured like it: the spot's own,
   * which the view is widened to take in unless they reach too far, and any other that may cross its ground.
   *
   * Keyed on those lines alone, so dragging the active one does not measure them all again.
   */
  const companionKey = JSON.stringify(kept.map(({ spot, line, l }) => [spot, line, l.a, l.b, l.rig, l.sag]))
  const { nearbyLines, land } = useMemo(() => {
    if (!customUtm && !whole) return { nearbyLines: [], land: null }
    const all = kept.filter(({ l }) => !tooLong(l)).map(({ spot, line, kind, l, working }) => ({ spot, line, kind, a: utmOf(l.a), b: utmOf(l.b), rig: l.rig, sag: l.sag, working }))
    const inReach = (p: Pos) => {
      if (!customUtm) return true
      const { a, b } = customUtm
      return Math.hypot(p.e - (a.e + b.e) / 2, p.n - (a.n + b.n) / 2) <= companionReach(Math.hypot(b.e - a.e, b.n - a.n))
    }
    const fitsIn = (c: (typeof all)[number]) => c.working && [c.a, c.b].every(inReach)
    const ofSpot = all.filter(fitsIn).map((c) => ({ ...c, widens: true }))
    const crossing = all.filter((c) => !fitsIn(c)).map((c) => ({ ...c, widens: false }))
    const land = landAround(customUtm, ofSpot.flatMap((c) => [c.a, c.b]))
    return { nearbyLines: [...ofSpot, ...crossing.filter((c) => (c.working || !land.rough) && mayCross(land, c.a, c.b))], land }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [companionKey, customUtm && Math.round(customUtm.a.e / 50), customUtm && Math.round(customUtm.a.n / 50), whole?.id])
  const publicNearby = nearbyLines.filter((c) => c.kind === 'public').length
  const mineNearby = nearbyLines.filter((c) => c.kind === 'saved' || c.kind === 'draft').length
  const companionLines = useMemo(
    () => nearbyLines.filter((c) => shows(c.kind)),
    [nearbyLines, showMine, showPublic],
  )
  useEffect(() => {
    for (const c of companionLines) {
      const span = Math.hypot(c.b.e - c.a.e, c.b.n - c.a.n)
      ensureTerrain(c.a, c.b, measuredHalfWidth(span, params)).catch((e: unknown) =>
        report('fetching elevation for the kept lines near this one', e),
      )
    }
  }, [companionLines])
  const companions = useMemo(() => {
    void terrainVersion
    return companionLines.flatMap((c) => {
      const sag = Math.max(SAG_MIN_PCT, c.sag ?? SAG_DEFAULT_PCT) / 100
      const measured = planLine(c.a, c.b, groundSampler, surfaceSampler, sag, params, c.rig, { roofs, water }, {
        tolerateGaps: true,
      })
      if (!measured) return []
      const m = measured.candidate
      return [{
        spot: c.spot, line: c.line, a: c.a, b: c.b,
        kind: c.widens ? 'spot' as const : 'saved' as const, color: c.working ? SPOT_COLOR : c.kind === 'public' ? PUBLIC_COLOR : MINE_COLOR,
        anchorA: m.a.anchor, anchorB: m.b.anchor, sagRatio: m.length > 0 ? m.sag / m.length : 0,
        noFall: measured.noFall.map((z): [number, number] => [z.from / m.length, z.to / m.length]),
      }]
    })
  }, [companionLines, terrainVersion])

  /**
   * A placed line with no measurement yet. The details panel renders regardless, blank and with a
   * placeholder chart, so placing a line always produces the panel it is going to fill.
   */
  const planPending = open && !planned

  /** Adopts a new pair of planned points. */
  const commit = (next: CustomPoints & Partial<LineSpec>) => {
    // Any hand movement ends an optimisation: it is descending from a point the user has left.
    optimizer.stop()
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
    if (id === null) return spots.close()
    if (id === PLANNED_ID) return
    const found = visible.find((c) => c.id === id)
    if (!found) return
    const rigged = Number.isFinite(found.a.aFrame) && Number.isFinite(found.b.aFrame)
    // Picking is looking: it changes no kept line, the draft line included.
    spots.openFound({
      a: { lat: found.a.lat, lon: found.a.lon },
      b: { lat: found.b.lat, lon: found.b.lon },
      rig: rigged ? { a: found.a.aFrame, b: found.b.aFrame } : null,
      sag: startSag(filters.minSag),
    })
  }

  /**
   * One step of the button's placement: A starts a new line, B finishes it and opens it. The line
   * already on the map survives until the first tap, so changing your mind costs nothing.
   */
  const placeNext = (at: LatLon) => {
    if (placing === 'a') {
      spots.beginNewLine()
      commit({ a: at, b: null, sag: startSag(filters.minSag) })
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
    commit({ a: which === 'a' ? at : null, b: which === 'b' ? at : null, sag: startSag(filters.minSag) })
  }

  /** The sidebar's way into the full view: of the open line, or with none of the whole spot. */
  const fullView = !full && (open || spotLines.length > 0) && (
    <FullViewButton
      onClick={() => {
        setFull(true)
        setTucked(true)
      }}
      title={open
        ? t('Fill the window: this line in three dimensions', 'Ganzes Fenster: diese Line in 3D')
        : t('Fill the window: all lines of this spot in three dimensions', 'Ganzes Fenster: alle Lines dieses Spots in 3D')}
    />
  )
  const saveButton = (
    <button className="keep" onClick={() => setSaving(true)} title={t('Keep this line, on its own or with others nearby', 'Diese Line speichern, allein oder mit anderen in der Nähe')}>
      {t('save', 'speichern')}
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
          <button className="keep" data-saved="true" onClick={spots.discardDraft} title={t('Throw this draft line away (undo brings it back)', 'Diesen Entwurf wegwerfen (rückgängig holt ihn zurück)')}>
            {t('discard', 'verwerfen')}
          </button>
        </>
      )
    }
    if (o.kind === 'found') {
      return (
        <>
          {saveButton}
          {spots.lib.draft
            ? editButton(
                t('edit (replaces draft)', 'bearbeiten (ersetzt Entwurf)'),
                t(
                  'Move its anchors and rig: it becomes your draft line, in place of the one you have (undo brings that back)',
                  'Anker und Rigg verschieben: Sie wird dein Entwurf und ersetzt den bisherigen (rückgängig holt ihn zurück)',
                ),
              )
            : editButton(
                t('edit', 'bearbeiten'),
                t('Move its anchors and rig: it becomes your draft line', 'Anker und Rigg verschieben: Sie wird dein Entwurf'),
              )}
        </>
      )
    }
    if (o.kind !== 'spot') return null
    return (
      <>
        {o.editing ? (
          <button className="keep" data-edit="true" onClick={spots.done} title={t('Stop editing; the line is saved as it is', 'Bearbeiten beenden; die Line ist so gespeichert')}>
            {t('done editing', 'fertig')}
          </button>
        ) : (
          editButton(
            t('edit', 'bearbeiten'),
            t('Move its anchors and rig; every change is saved as you make it', 'Anker und Rigg verschieben; jede Änderung wird sofort gespeichert'),
          )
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
   * terrain at. Below the one the search ran at, it hides nothing.
   */
  const visible = useMemo(
    () => [...(natural ? nationwide.lines : []), ...(withUrban ? urban.lines : [])]
      .filter((c) => passes(c, filters))
      .sort((a, b) => b.score - a.score),
    [nationwide.lines, urban, natural, withUrban, filters],
  )

  /** The found lines that may cross the ground of the 3D view, without the open one. */
  const foundNearby = useMemo(() => {
    if (!foundIn3d || !full || !land || land.rough) return []
    const { centre: { e, n }, halfSide } = land
    const box = boxOf([-halfSide, halfSide].flatMap((x) => [-halfSide, halfSide].map((y) => toWgs84(e + x, n + y))))
    const near = (p: Pos, q: Pos) => Math.hypot(p.e - q.e, p.n - q.n) < 1
    return visible.filter((c) => touches(box, c.a, c.b)).flatMap((c) => {
      const [a, b] = [utmOf(c.a), utmOf(c.b)]
      const isOpen = customUtm && ((near(a, customUtm.a) && near(b, customUtm.b)) || (near(a, customUtm.b) && near(b, customUtm.a)))
      return isOpen || !mayCross(land, a, b) ? [] : [{ id: c.id, a, b, rigA: c.a.aFrame || 0, rigB: c.b.aFrame || 0 }]
    })
  }, [foundIn3d, full, customUtm, land, visible])
  useEffect(() => {
    for (const p of foundNearby.flatMap((c) => [c.a, c.b])) {
      ensureTerrain(p, p, 1).catch((e: unknown) => report('fetching elevation for the potential lines near this one', e))
    }
  }, [foundNearby])
  /** Not measured, only hung over the ground: there can be two hundred of them. */
  const foundCompanions = useMemo(() => {
    void terrainVersion
    return foundNearby.flatMap(({ id, a, b, rigA, rigB }) => {
      const anchorA = groundSampler.sample(a.e, a.n) + rigA
      const anchorB = groundSampler.sample(b.e, b.n) + rigB
      if (Number.isNaN(anchorA + anchorB)) return []
      return [{
        id, a, b, anchorA, anchorB, kind: 'found' as const, color: FOUND_COLOR, noFall: [],
        sagRatio: Math.max(SAG_MIN_PCT, startSag(filters.minSag) ?? SAG_DEFAULT_PCT) / 100,
      }]
    })
  }, [foundNearby, terrainVersion, filters.minSag])
  const companions3d = [...companions, ...foundCompanions]

  /** How many lines are on screen. Not out of how many: only the lines around the view are ever loaded. */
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
   * What the ground in view cannot give, said before a line is placed there rather than after it.
   */
  const offMap = useMemo(() => {
    if (!view) return null
    const [e, n] = toUtm33((view[0] + view[2]) / 2, (view[1] + view[3]) / 2)
    if (!measurable(e, n)) return MEASURABLE.some((name) => stateInView(name, view)) ? null : ('nothing' as const)
    // From further out the middle of the view says little about the rest of it.
    if (zoom < LINES_FROM) return null
    if (abroad(e, n)) return sourceFor(e, n) ? ('abroad' as const) : ('abroadEstimated' as const)
    return sourceFor(e, n) ? null : ('estimated' as const)
  }, [view, zoom])

  // The planned line is exempt from every filter and from the validity gate, by design.
  const selected = open ? (planned?.candidate ?? null) : null
  const noFallShown = useMemo(
    () => (selected && planned ? planned.noFall.map((z): [number, number] => [z.from / selected.length, z.to / selected.length]) : []),
    [selected, planned],
  )

  const optimizer = useOptimizer({
    line, between: customUtm, sagRatio: sagPct / 100, scene,
    onStep: (ends) => setLine((l) => ({ ...l, ...ends })),
    onFailed: setTerrainFailed,
  })

  const shownProfile = useMemo(() => {
    if (!selected?.profile) return null
    return unpackProfile(
      selected.profile,
      selected.length,
      selected.a.anchor,
      selected.b.anchor,
      sagPct / 100,
      params,
    )
  }, [selected, sagPct])

  const around = useSurroundings(selected, shownProfile?.length ?? 0, { terrain: terrainVersion, cover: coverVersion, attempt })
  const retry = () => {
    setTerrainFailed(null)
    setAttempt((n) => n + 1)
    around.rereadSurface()
  }

  /**
   * Everything measured against roads and water is rebuilt whenever any of it lands.
   *
   * Not on the corridor fetch above resolving: the 3D view asks for the square around the line, so
   * whichever of the two asked second was told nothing had arrived and this never fired. The
   * profile then kept the clearance it was built with -- three metres over what the chart was by
   * then drawing as a lake.
   */
  useEffect(() => onCoverChange(() => setCoverVersion((v) => v + 1)), [])

  /**
   * The URL, rewritten in place as the view changes.
   *
   * Hidden found lines are not worth a word while a line is open, because a link to a line starts
   * without them anyway.
   */
  const search = useMemo(
    () =>
      toSearch({
        bbox,
        line,
        name: ownName,
        basemapMix: changed(basemapMix, MIX_DEFAULT),
        full: changed(full && open, false),
        showFound: showFound || open ? null : false,
        filters: movedFilters(filters),
      }),
    [bbox, line, ownName, basemapMix, showFound, full, filters, open],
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

  const kinds = [
    { name: t('natural', 'natürlich'), help: t('Both ends on the ground. Walk in and rig.', 'Beide Enden am Boden. Hingehen und riggen.'), on: showNatural, set: setShowNatural,
      count: nationwide.all?.count ?? 0 },
    { name: t('urban', 'urban'),
      help: t(
        'At least one end on a roof. Needs access to the building and permission to rig off it.',
        'Mindestens ein Ende auf einem Dach. Braucht Zugang zum Gebäude und die Erlaubnis, dort zu riggen.',
      ),
      on: showUrban, set: setShowUrban, count: urban.lines.length },
  ]

  const centre = bbox && { lat: (bbox[0] + bbox[2]) / 2, lon: (bbox[1] + bbox[3]) / 2 }

  const activeFilters: ActiveFilter[] = [
    ...(natural ? [] : [{ label: showUrban ? t('urban only', 'nur urban') : t('no anchors allowed', 'keine Anker erlaubt'), clear: () => setShowNatural(true) }]),
    ...activeIn(filters, setFilter, filterSag),
  ]

  return (
    <>
      <header ref={header}>
        {(keepsLines || spots.shared || panel === 'mine') && (
          <button
            className="spotsbtn"
            data-active={panel === 'mine' || undefined}
            disabled={panelHeld}
            onClick={() => togglePanel('mine')}
            title={t('Lines you have kept', 'Deine gespeicherten Lines')}
          >
            ☰ <Label full={`${t('My lines', 'Meine Lines')}${mineCount ? ` (${mineCount})` : ''}`} short={t('Mine', 'Meine')} />
          </button>
        )}
        {PUBLIC_COUNT > 0 && (
          <button
            className="spotsbtn"
            data-public
            data-active={panel === 'public' || undefined}
            disabled={spots.holding}
            onClick={() => togglePanel('public')}
            title={t('Documented lines everybody can see', 'Dokumentierte Lines, die alle sehen können')}
          >
            ☰ <Label full={`${t('Public lines', 'Öffentliche Lines')} (${PUBLIC_COUNT})`} short={t('Public', 'Öffentliche')} />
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
            title={t('Open this view in Google Maps satellite imagery', 'Diesen Ausschnitt im Satellitenbild von Google Maps öffnen')}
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
          title={t('Source code, and how the search works', 'Quellcode, und wie die Suche funktioniert')}
        >
          <Label full="GitHub ↗" short="GH ↗" />
        </a>
        {keepsLines && <SecretToggle secrets={spots.secrets} className="spotsbtn" />}
        <ShareButton className="share" url={lineUrl} secret={secretOpen} />
        <button
          className="guidebtn"
          onClick={guide.show}
          title={t('What this is, where the data comes from, and how to use it', 'Was das ist, woher die Daten kommen und wie man es benutzt')}
          aria-label={t('About Highline Finder', 'Über Highline Finder')}
        >
          i
        </button>
      </header>
      {spots.unsaved && <UnsavedBanner spots={spots} />}

      <div className="layout">
        {panel === 'public' && (
          <PublicPanel spots={spots} fullView={fullView} centre={centre} onLit={setLit} onFocus={focusOn} onBack={backToList} onClose={closePanel} />
        )}
        {panel === 'mine' && (
          <SpotsPanel
            spots={spots}
            fullView={fullView}
            line={line}
            lineUrl={lineUrl}
            centre={centre}
            arrived={arriving}
            saving={saving}
            onSaving={setSaving}
            onLit={setLit}
            onFocus={focusOn}
            onBack={backToList}
            onClose={panelHeld ? null : closePanel}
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
              aria-label={t('basemap blend', 'Kartenhintergrund überblenden')}
              onChange={(e) => setBasemapMix(Number(e.target.value))}
            />
            <div className="ticks">
              {basemapNames().map((name, i) => (
                <button
                  key={i}
                  data-active={Math.abs(basemapMix - i) < 0.05}
                  onClick={() => setBasemapMix(i)}
                >
                  {name}
                </button>
              ))}
            </div>
          </div>

            <div className="layers">
              {mineCount > 0 && (
                <Layer name={t('My lines', 'Meine Lines')} note={mineCount} on={showMine} onToggle={toggleMine} disabled={spots.holding} data-mine />
              )}
              {PUBLIC_COUNT > 0 && (
                <Layer name={t('Public lines', 'Öffentliche Lines')} note={`${PUBLIC_COUNT} ${t('lines', 'Lines')}`} on={showPublic} onToggle={togglePublic} data-public />
              )}
                {/* Pointing at the count is the natural gesture when hunting for the lines it
                    counts, so it is also what swells them. Focus as well as hover, for a keyboard. */}
                <Layer
                  name={t('Potential lines', 'Potenzielle Lines')}
                  note={
                    !showFound ? ''
                    : zoom < LINES_FROM ? (
                      nationwide.overview ? `~${roughly(aboutLinesHere)} ${t('here', 'hier')}`
                      : !nationwide.error && <Spinner label={t('loading', 'lädt')} />
                    )
                    : nationwide.loading ? <Spinner label={t('loading', 'lädt')} />
                    : `${grouped(linesHere)} ${t('here', 'hier')}`
                  }
                  on={showFound}
                  onToggle={toggleFound}
                  onPointerEnter={() => setEmphasiseLines(true)}
                  onPointerLeave={() => setEmphasiseLines(false)}
                  onFocus={() => setEmphasiseLines(true)}
                  onBlur={() => setEmphasiseLines(false)}
                >
                  {showFound && (
                    <button className="more" aria-expanded={showFilters} onClick={() => setShowFilters(!showFilters)}>
                      {t('filters', 'Filter')}
                      {activeFilters.length > 0 && <span className="count">{activeFilters.length}</span>}
                      <i aria-hidden="true" />
                    </button>
                  )}
                  {showFound && activeFilters.length > 0 && <FilterChips active={activeFilters} />}
                </Layer>
                <Layer
                  name={t('Protected areas', 'Schutzgebiete')}
                  note={!showProtected ? '' : zoom < PROTECTED_FROM ? t('zoom in', 'näher zoomen') : t('click one for its name', 'anklicken für den Namen')}
                  on={showProtected}
                  onToggle={setShowProtected}
                  data-protected
                />
            </div>
          {showFound && showFilters && nationwide.all && (
            <FilterPanel filters={filters} onFilter={setFilter} onSag={filterSag} active={activeFilters} ranges={nationwide.all.ranges}>
              {DEV_MODE && (
                <>
                  <h2 style={{ marginTop: 14 }}>{t('Anchors', 'Anker')}</h2>
                  <div className="kinds">
                    {kinds.map(({ name, help, on, set, count }) => (
                      <button key={name} data-active={on} onClick={() => set(!on)} title={help}>
                        <b>{name}</b>
                        <span>{grouped(count)}</span>
                      </button>
                    ))}
                  </div>
                </>
              )}
            </FilterPanel>
          )}
          {nationwide.error !== null && (
            <div className="togglenote">
              <strong>{t('Potential lines did not load.', 'Potenzielle Lines nicht geladen.')}</strong> <Failure error={nationwide.error} onRetry={nationwide.retry} />
            </div>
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
              placing ? t('Stop placing', 'Setzen abbrechen')
              : spots.holding ? t('Stop editing this line; it is saved as it is', 'Bearbeiten beenden; die Line ist so gespeichert')
              : spots.lib.draft ? t(
                  'Place two anchors for a new draft line; the first one replaces the draft line you have (undo brings it back)',
                  'Zwei Anker für einen neuen Entwurf setzen; der erste ersetzt deinen bisherigen (rückgängig holt ihn zurück)',
                )
              : t('Place two anchors on the map', 'Zwei Anker auf der Karte setzen')
            }
          >
            {placing
              ? t(`Tap the map for point ${placing.toUpperCase()} — cancel`, `Punkt ${placing.toUpperCase()} auf der Karte antippen – abbrechen`)
              : spots.holding
                ? t('Done editing', 'Bearbeiten beenden')
                : spots.lib.draft
                  ? t('Plan a new line (replaces draft)', 'Neue Line planen (ersetzt Entwurf)')
                  : t('Plan a line', 'Line planen')}
          </button>

        </div>

          <MapView
            params={params}
            visible={visible}
            emphasiseLines={emphasiseLines}
            open={open || !!spots.spot}
            basemapMix={basemapMix}
            heat={heat}
            protectedAreas={protectedAreas}
            initialBbox={initial.bbox}
            fix={fix}
            locating={locating}
            onLocate={setLocating}
            custom={line}
            noFall={noFallShown}
            whose={spots.open.kind === 'spot' || spots.open.kind === 'draft' ? 'mine' : spots.open.kind === 'public' ? 'public' : 'other'}
            editable={spots.editable}
            canClear={!spots.holding}
            showLines={showFound}
            onSelect={select}
            placing={placing}
            onPlace={placeNext}
            onSetCustom={setCustomPoint}
            onClearCustom={spots.close}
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
            <div className="offmap" data-where={offMap}>
              {offMap === 'estimated' ? (
                t(
                  <>
                    <b>Canopy estimated here:</b> the trees come from a satellite canopy map that
                    can be metres off, and buildings are as high as OpenStreetMap says.
                  </>,
                  <>
                    <b>Bäume hier geschätzt:</b> Sie stammen aus einer Satellitenkarte, die um Meter
                    danebenliegen kann. Gebäudehöhen kommen aus OpenStreetMap.
                  </>,
                )
              ) : offMap === 'abroadEstimated' ? (
                t(
                  <>
                    <b>Little is known here:</b> trees are an estimate that can be metres off, and buildings, roads,
                    railways, water and protected areas are missing. Czech terrain and some of the Polish is
                    coarse, and rock towers are missing from it.
                  </>,
                  <>
                    <b>Hier ist wenig bekannt:</b> Bäume sind geschätzt und können um Meter danebenliegen. Gebäude,
                    Straßen, Bahnen, Wasser und Schutzgebiete fehlen. In Tschechien und Teilen Polens ist das Gelände
                    grob, und Felstürme fehlen darin.
                  </>,
                )
              ) : offMap === 'abroad' ? (
                t(
                  <>
                    <b>Only heights here:</b> buildings, roads, railways, water and protected areas are
                    missing outside Germany, and nothing warns of them.
                  </>,
                  <>
                    <b>Hier nur Höhen:</b> Gebäude, Straßen, Bahnen, Wasser und Schutzgebiete fehlen
                    außerhalb Deutschlands, und nichts warnt davor.
                  </>,
                )
              ) : (
                t(
                  <>
                    Nothing to measure here. Every height this tool reads comes from a German state
                    survey, so outside Germany there is nothing to fetch. Zoom out to find your
                    way back.
                  </>,
                  <>
                    Hier gibt es nichts zu messen. Alle Höhen kommen von den deutschen
                    Landesvermessungsämtern, außerhalb Deutschlands gibt es keine. Zoom heraus, um
                    zurückzufinden.
                  </>,
                )
              )}
            </div>
          )}

          {(selected || planPending || whole) && (
            <Details
              c={selected}
              profile={shownProfile}
              wings={around.wings}
              cover={around.cover}
              params={params}
              roadState={roadState}
              onRoof={around.onRoof}
              optimizing={optimizer.running}
              offer={optimizer.offer}
              onOptimize={optimizer.toggle}
              found={spots.open.kind === 'found' ? spots.open : null}
              planned={planned}
              at={line.a && line.b ? { a: line.a, b: line.b } : null}
              tooLong={tooLong(line)}
              failures={{ terrain: terrainFailed, surface: around.surfaceFailure, roads: roadFailure }}
              onRetry={retry}
              fetching={fetchingElevation}
              canopy={around.canopy}
              assumedRoof={around.assumedRoof}
              earthMoved={around.earthMoved}
              sag={{ pct: sagPct, floor: SAG_MIN_PCT }}
              onSag={foundOpen ? filterSag : setSagPct}
              whole={whole}
              full={full}
              onFull={setFull}
              onMoveAnchor={moveAnchor}
              onFlip={flipAnchors}
              picked={picked}
              onPick={setPicked}
              rig={line.rig}
              onRig={setRig}
              companions={companions3d}
              onCompanion={(i) => {
                const c = companions3d[i]
                if (!c) return
                if ('id' in c) select(c.id)
                else openSaved(c.spot, c.line)
              }}
              lineSwitches={land && !land.rough && (
                <>
                  {/* Not the open spot's own kind: hiding that closes the spot, and with it this view. */}
                  {mineNearby > 0 && spots.open.kind !== 'spot' && (
                    <Layer name={t('My lines', 'Meine Lines')} note={showMine && `${mineNearby} ${moreHere()}`} on={showMine} onToggle={setShowMine} data-mine />
                  )}
                  {publicNearby > 0 && !atPublic && (
                    <Layer name={t('Public lines', 'Öffentliche Lines')} note={showPublic && `${publicNearby} ${moreHere()}`} on={showPublic} onToggle={setShowPublic} data-public />
                  )}
                  <Layer
                    name={t('Potential lines', 'Potenzielle Lines')}
                    note={foundIn3d && (nationwide.loading ? <Spinner label={t('loading', 'lädt')} /> : `${grouped(foundNearby.length)} ${t('here', 'hier')}`)}
                    on={foundIn3d}
                    onToggle={atPublic ? setFoundByPublic : setShowFound}
                  />
                </>
              )}
              editable={spots.editable}
              holding={spots.holding}
              keep={open && placeButtons}
              onClose={spots.close}
            />
          )}
        </div>
      </div>

      {guide.open && <Guide onClose={guide.close} onOpenMine={() => panel !== 'mine' && togglePanel('mine')} />}
    </>
  )
}
