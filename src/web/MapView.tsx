import type { Bbox } from './inView.js'
import { useEffect, useRef, useState } from 'react'
import * as maplibregl from 'maplibre-gl'
import type { Map as MlMap } from 'maplibre-gl'
import type { Params } from '../shared/types.js'
import type { FoundLine } from '../shared/foundLines.js'
import { t, useLang } from './i18n.js'
import { report } from './report.js'
import {
  BLEND_STOPS, CANOPY_STATES, EMPHASIS_MS, HEAT_UNTIL, LINES_FROM, MINE_COLOR, PUBLIC_COLOR, FOUND_COLOR, SPAN_CAPS,
  basemapOpacity, basemapVisible, dataAttribution, lineOpacity, lineWidth, osmAttr, stopAt,
} from './mapStyle.js'
import { PLANNED_ID } from '../shared/plan.js'
import type { HeatSpot } from './heat.js'
import type { ProtectedArea } from '../shared/protectedAreas.js'
import { spanGeometry, type CustomPoints, type LatLon } from './planPoints.js'
import type { Fix } from './locate.js'
import { LocateControl } from './locateControl.js'
import { installLoadingOverlay } from './loadingOverlay.js'
import { installProbeOverlay } from './probeOverlay.js'
import { installHoverMarker } from './hoverMarker.js'
import { toUtm33, toWgs84 } from '../shared/geo.js'
import { sideHalfWidthAt } from '../shared/profile.js'

/**
 * Feature ids must be numeric: MapLibre cannot use a non-numeric string id with feature-state, and
 * a paint expression that reads feature-state on such a source silently fails to render. So the id
 * is the array index and the candidate's own id travels in `properties.cid`.
 *
 * Emitted worst-first, because MapLibre draws later features over earlier ones, so the best line in
 * a bundle of overlapping ones is the one you see and can click. Sorted here rather than relying on
 * the order the caller passes -- and after the index is assigned, so ids still line up with the
 * array the selection effect searches.
 */
function toGeoJson(cs: FoundLine[]): GeoJSON.FeatureCollection {
  return {
    type: 'FeatureCollection',
    features: cs
      .map((c, i) => ({
        type: 'Feature' as const,
        id: i,
        properties: { cid: c.id, score: c.score, length: c.length },
        geometry: {
          type: 'LineString' as const,
          coordinates: [[c.a.lon, c.a.lat], [c.b.lon, c.b.lat]],
        },
      }))
      .sort((x, y) => x.properties.score - y.properties.score),
  }
}

const emptyCollection: GeoJSON.FeatureCollection = { type: 'FeatureCollection', features: [] }


/** Where a visit without a view in its link starts: all of Germany, south-west and north-east. */
const GERMANY: [[number, number], [number, number]] = [
  [5.87, 47.27],
  [15.04, 55.06],
]

/**
 * The found lines from far out, as a heatmap rather than circles: the question at that zoom is
 * "where is there anything", and overlapping soft blobs answer it where hundreds of discrete dots
 * would just read as noise.
 */
const heatGeoJson = (spots: HeatSpot[]): GeoJSON.FeatureCollection => ({
  type: 'FeatureCollection',
  features: spots.map(({ lat, lon, weight }) => ({
    type: 'Feature',
    properties: { weight },
    geometry: { type: 'Point', coordinates: [lon, lat] },
  })),
})

/**
 * The lens the line's clearance is actually measured across, as a polygon.
 *
 * Zero half-width at each anchor, widest at midspan -- see shared/profile.ts. Drawn because the
 * band is otherwise invisible: a line rejected for what stands three metres to its side looks, on
 * the map, like a line over open ground. Twenty-four points a side is smooth at any zoom the
 * planner is usable at, and the shape is built in projected metres and converted once per point so
 * the two edges stay parallel to the span rather than to the meridian.
 */
function bandFeature(a: LatLon, b: LatLon, p: Params): GeoJSON.FeatureCollection {
  const [ae, an] = toUtm33(a.lat, a.lon)
  const [be, bn] = toUtm33(b.lat, b.lon)
  const length = Math.hypot(be - ae, bn - an)
  if (!(length > 0) || !(sideHalfWidthAt(0.5, length, p) > 0)) return emptyCollection

  const pe = -(bn - an) / length
  const pn = (be - ae) / length
  const STEPS = 24
  const edge = (sign: number) =>
    Array.from({ length: STEPS + 1 }, (_, i) => {
      const t = i / STEPS
      const half = sideHalfWidthAt(t, length, p) * sign
      const w = toWgs84(ae + (be - ae) * t + pe * half, an + (bn - an) * t + pn * half)
      return [w.lon, w.lat] as [number, number]
    })
  const ring = [...edge(1), ...edge(-1).reverse()]
  return {
    type: 'FeatureCollection',
    features: [
      { type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [ring] } },
    ],
  }
}

export interface SavedDrawn {
  /** A saved or public spot's id, or 'draft' or 'shared'. */
  spot: string
  line: number
  kind: 'saved' | 'draft' | 'shared' | 'public'
  a: LatLon
  b: LatLon
  /** In the spot being worked in. */
  working: boolean
  /** Pointed at from the list. */
  lit: boolean
}

/** Everything of one's own is in the one colour, a shared spot's lines violet until they are saved. */
const KIND_COLOUR: maplibregl.ExpressionSpecification = ['match', ['get', 'kind'], 'shared', '#a78bfa', 'public', PUBLIC_COLOR, MINE_COLOR]

/** The open line and its casing, by whose it is. */
const OPEN_COLOURS = {
  other: ['#22c55e', '#052e16'],
  mine: [MINE_COLOR, '#14124a'],
  public: [PUBLIC_COLOR, '#083344'],
} as const

/** Metres of ground round a spot's outermost anchors, so they sit inside its circle rather than on it. */
const SPOT_MARGIN = 15
/** Pixels: a spot never shrinks below this, so zoomed out it is still a mark you can see and click. */
const SPOT_MIN_RADIUS = 9
/** Fractions of the map's shorter side: a spot's circle starts to fade once it is this wide... */
const SPOT_FADE_FROM = 0.25
/** ...and is gone at this width, where it no longer marks a place but only tints the map. */
const SPOT_GONE_AT = 0.5

type Expression = maplibregl.ExpressionSpecification

/**
 * The circle's radius in pixels at zoom `z`: the ground it covers, but never less than the minimum.
 * `r0` is the ground radius in pixels at zoom 0; each zoom level doubles it. A zoom expression may
 * only be the input of the outermost interpolate, so everything that depends on it is built per stop.
 */
const spotRadius = (z: number): Expression => ['max', SPOT_MIN_RADIUS, ['*', ['get', 'r0'], 2 ** z]]

const SPOT_RADIUS = [
  'interpolate', ['exponential', 2], ['zoom'],
  ...Array.from({ length: 23 }, (_, z) => [z, spotRadius(z)]).flat(),
] as Expression

/** 1 while the circle is small on a `screen` pixels wide map, falling to 0 as it widens to the limit. */
const sizeFade = (z: number, screen: number): Expression => [
  'max', 0,
  ['min', 1, ['/', ['-', SPOT_GONE_AT * screen, ['*', 2, spotRadius(z)]], (SPOT_GONE_AT - SPOT_FADE_FROM) * screen]],
]

/** Fainter towards the whole country, where many spots would otherwise blot the map. */
const countryFade = (z: number, far: number, near: number) => far + (near - far) * Math.min(1, Math.max(0, (z - 5) / 5))

/**
 * The circles' opacity for a map whose shorter side is `screen` pixels. Linear between half zoom
 * levels, which follows the doubling radius closely enough for a fade.
 */
function spotFading(screen: number) {
  const byZoom = (value: (z: number) => Expression) =>
    ['interpolate', ['linear'], ['zoom'], ...Array.from({ length: 45 }, (_, i) => [i / 2, value(i / 2)]).flat()] as Expression
  return {
    'circle-opacity': byZoom((z) => ['*', sizeFade(z, screen), ['case', ['get', 'lit'], 0.9, countryFade(z, 0.5, 0.55)]]),
    'circle-stroke-opacity': byZoom((z) => ['*', sizeFade(z, screen), countryFade(z, 0.9, 0.95)]),
  }
}

export interface Focus {
  bbox: Bbox
  key: number
  /** For a line that only has to be in sight: the share of the map, from below, that its card covers. */
  covered?: number
}

/** The share of a phone's map the open line's card may cover, as in the stylesheet. */
export const CARD_SHARE = 0.55
/** What the background slider takes of a phone's map at the top, in pixels. */
const SLIDER_ROOM = 70
/** Below this many pixels a line is too small to count as in sight. */
const IN_SIGHT = 30

/** Whether these bounds can be made out in the part of the map above the card. */
function inSight(m: maplibregl.Map, [south, west, north, east]: Bbox, covered: number): boolean {
  const { clientWidth, clientHeight } = m.getCanvas()
  const a = m.project([west, south])
  const b = m.project([east, north])
  const within = [a, b].every((p) => p.x > 0 && p.x < clientWidth && p.y > (covered && SLIDER_ROOM) && p.y < clientHeight * (1 - covered))
  return within && a.dist(b) > IN_SIGHT
}

const mapScreen = (m: maplibregl.Map) => Math.min(m.getCanvas().clientWidth, m.getCanvas().clientHeight)

/** Once a circle starts to fade, the lines inside it are what is clicked, not the circle. */
const spotClickable = (m: maplibregl.Map, f: maplibregl.MapGeoJSONFeature) =>
  f.layer.id !== 'saved-dot' ||
  2 * Math.max(SPOT_MIN_RADIUS, Number(f.properties.r0) * 2 ** m.getZoom()) < SPOT_FADE_FROM * mapScreen(m)

/**
 * Each kept line, and a circle per spot covering all its anchors, for when the lines are too small
 * to see. The circle is centred on the box round the anchors, which needs a smaller radius than
 * their average would.
 */
function savedFeatures(saved: SavedDrawn[]): GeoJSON.FeatureCollection {
  const props = (s: SavedDrawn) => ({ spot: s.spot, line: s.line, kind: s.kind, working: s.working, lit: s.lit })
  const spots = new Map<string, SavedDrawn[]>()
  for (const s of saved) spots.set(s.spot, [...(spots.get(s.spot) ?? []), s])
  return {
    type: 'FeatureCollection',
    features: [
      ...saved.map((s) => ({
        type: 'Feature' as const,
        properties: props(s),
        geometry: { type: 'LineString' as const, coordinates: [[s.a.lon, s.a.lat], [s.b.lon, s.b.lat]] },
      })),
      ...[...spots.values()].map((lines) => {
        const ends = lines.flatMap((l) => [l.a, l.b])
        const lats = ends.map((p) => p.lat)
        const lons = ends.map((p) => p.lon)
        const centre = { lat: (Math.min(...lats) + Math.max(...lats)) / 2, lon: (Math.min(...lons) + Math.max(...lons)) / 2 }
        const metres = Math.max(...ends.map((p) => spanGeometry(centre, p).length)) + SPOT_MARGIN
        // Web Mercator at MapLibre's 512-pixel tiles: the equator's length over the zoom-0 world width.
        const metresPerPixel0 = (40_075_016.686 * Math.cos((centre.lat * Math.PI) / 180)) / 512
        return {
          type: 'Feature' as const,
          properties: { ...props(lines[0]!), lit: lines.some((l) => l.lit), r0: metres / metresPerPixel0 },
          geometry: { type: 'Point' as const, coordinates: [centre.lon, centre.lat] },
        }
      }),
    ],
  }
}

function lockMarker(marker: maplibregl.Marker, editable: boolean) {
  marker.setDraggable(editable)
  const node = marker.getElement()
  node.dataset.editing = String(editable)
  node.title = editable
    ? t('Drag to move this anchor', 'Ziehen, um diesen Anker zu verschieben')
    : t('Edit the line to move this anchor', 'Line bearbeiten, um diesen Anker zu verschieben')
}

function lineFeature(a: LatLon, b: LatLon): GeoJSON.FeatureCollection {
  return {
    type: 'FeatureCollection',
    features: [
      {
        type: 'Feature',
        properties: {},
        geometry: { type: 'LineString', coordinates: [[a.lon, a.lat], [b.lon, b.lat]] },
      },
    ],
  }
}

interface Props {
  /** What the band around the planned line is measured with. */
  params: Params
  visible: FoundLine[]
  /** Swell the found lines, while the control that counts them is under the pointer. */
  emphasiseLines: boolean
  /** Whether a line or a spot is open, which is what a tap on bare map closes first. */
  open: boolean
  basemapMix: number
  heat: HeatSpot[]
  protectedAreas: ProtectedArea[]
  /** south, west, north, east from the URL; without one the map opens on all of Germany. */
  initialBbox: [number, number, number, number] | null
  /** Where the device says it is, or null when nobody is asking. */
  fix: Fix | null
  /** Whether the device is being followed, and the control that turns that on and off. */
  locating: boolean
  onLocate: (following: boolean) => void
  custom: CustomPoints
  /** The planned line's no-fall zones, as fractions of its span from A. */
  noFall: [number, number][]
  /** Whose the open line is, which decides its colour. */
  whose: keyof typeof OPEN_COLOURS
  /** Whether the anchors may be dragged: only while the line is being edited. */
  editable: boolean
  /** Whether the open line may be closed from here; not while a saved line is held for editing. */
  canClear: boolean
  showLines: boolean
  onSelect: (id: string | null) => void
  /** Which point the next click on the map places, or null when a click means what it usually does. */
  placing: 'a' | 'b' | null
  onPlace: (at: LatLon) => void
  onSetCustom: (which: 'a' | 'b', at: LatLon | null) => void
  onClearCustom: () => void
  onMoveAnchor: (which: 'a' | 'b', at: LatLon) => void
  /** The kept and public lines other than the one being planned, drawn faintly. */
  saved: SavedDrawn[]
  /** A line is null where the circle round a spot was clicked, which opens the spot itself. */
  onOpenSaved: (spot: string, line: number | null) => void
  /** Where to fly to; a new key flies again. */
  focus: Focus | null
  onViewport: (bbox: [number, number, number, number], zoom: number) => void
}

/** OpenStreetMap wants its credit readable without a click, so it stays out of the collapsed box. */
function osmCredit(): maplibregl.IControl {
  const credit = document.createElement('div')
  credit.className = 'maplibregl-ctrl osm-credit'
  credit.innerHTML = osmAttr()
  return { onAdd: () => credit, onRemove: () => credit.remove() }
}

/** The controls whose texts are set as they are added, so a switch of the language adds them anew. */
function addControls(m: MlMap, locate: LocateControl): () => void {
  // MapLibre takes its texts when the map is built, and reads them from here ever after.
  Object.assign(m._locale, {
    'AttributionControl.ToggleAttribution': t('Toggle attribution', 'Quellen ein- oder ausblenden'),
    'Map.Title': t('Map', 'Karte'),
    'NavigationControl.ZoomIn': t('Zoom in', 'Vergrößern'),
    'NavigationControl.ZoomOut': t('Zoom out', 'Verkleinern'),
  })
  m.getCanvas().setAttribute('aria-label', m._locale['Map.Title']!)
  /**
   * Always the button, never the bar.
   *
   * MapLibre collapses the credits behind an "i" only on a narrow screen, and left to itself a
   * desktop map spreads them across the bottom edge. That was fine at four surveys. There are
   * now more than a dozen -- every state orthophoto that might be on screen, plus the reliefs,
   * plus OpenStreetMap -- and the strip ran the width of the window, over the map, permanently.
   * Compact keeps every credit a click away at every width, which is what the licences ask for.
   */
  const credits = new maplibregl.AttributionControl({ customAttribution: dataAttribution(), compact: true })
  const zoom = new maplibregl.NavigationControl({ showCompass: false })
  const osm = osmCredit()
  m.addControl(credits, 'bottom-right')
  // MapLibre opens the compact credits as they are added and has no option against it.
  m.getContainer().querySelector('.maplibregl-ctrl-attrib')!.classList.remove('maplibregl-compact-show')
  m.addControl(zoom, 'top-left')
  m.addControl(locate, 'top-left')
  m.addControl(osm, 'bottom-right')
  return () => [credits, zoom, locate, osm].forEach((c) => m.removeControl(c))
}

export function MapView({
  params,
  visible,
  emphasiseLines,
  open,
  basemapMix,
  heat,
  protectedAreas,
  initialBbox,
  fix,
  locating,
  onLocate,
  custom,
  noFall,
  whose,
  editable,
  canClear,
  showLines,
  onSelect,
  placing,
  onPlace,
  onSetCustom,
  onClearCustom,
  onMoveAnchor,
  saved,
  onOpenSaved,
  focus,
  onViewport,
}: Props) {
  const [menu, setMenu] = useState<{ x: number; y: number; lat: number; lon: number } | null>(null)
  // Read inside the map's own handlers, which are registered once and would otherwise see the menu
  // as it was when the map was built.
  const menuRef = useRef(menu)
  menuRef.current = menu
  /** Read in the same handlers, to tell a tap that clears something from a tap that clears nothing. */
  const openRef = useRef(open)
  openRef.current = open
  const placingRef = useRef({ placing, onPlace })
  placingRef.current = { placing, onPlace }
  const el = useRef<HTMLDivElement>(null)
  const map = useRef<MlMap | null>(null)
  const anchorMarkers = useRef<Partial<Record<'a' | 'b', maplibregl.Marker>>>({})
  const dragging = useRef<'a' | 'b' | null>(null)
  const onMoveAnchorRef = useRef(onMoveAnchor)
  onMoveAnchorRef.current = onMoveAnchor
  /**
   * Whether the style has finished loading, as state rather than a ref.
   *
   * Every effect below both guards on this and lists it, so anything that arrived before the map
   * was ready gets applied the moment it is. A ref cannot do that -- flipping it re-runs nothing,
   * so state set once at mount and never touched again (a view restored from the URL, say) would
   * be dropped silently.
   */
  const [ready, setReady] = useState(false)
  const lang = useLang()
  const removeOverlay = useRef<(() => void) | null>(null)
  const onSelectRef = useRef(onSelect)
  onSelectRef.current = onSelect
  const onOpenSavedRef = useRef(onOpenSaved)
  onOpenSavedRef.current = onOpenSaved
  // Read when the layer is first added, which can happen after the pointer is already on the button.
  const emphasiseLinesRef = useRef(emphasiseLines)
  emphasiseLinesRef.current = emphasiseLines
  const onViewportRef = useRef(onViewport)
  /**
   * Whether the last thing to touch the map was a finger.
   *
   * A phone has no right-click, so the menu that places a custom anchor was unreachable on one --
   * which is most of where this map gets opened. Read from `pointerdown` on the canvas rather than
   * from the click that follows, because a click event is a PointerEvent in some browsers and a
   * plain MouseEvent in others, and only the first is reliably labelled.
   */
  const touching = useRef(false)
  /** Whether the next position moves the camera: set by the button, spent on the first fix. */
  const flyToFix = useRef(false)
  // The control is built once with the map, so it reads the toggle through refs rather than closing
  // over the value it was born with.
  const locateCtrl = useRef<LocateControl | null>(null)
  const locateState = useRef({ locating, onLocate })
  locateState.current = { locating, onLocate }
  onViewportRef.current = onViewport

  useEffect(() => {
    if (!el.current || map.current) return
    const bounds = new maplibregl.LngLatBounds()
    if (initialBbox) {
      const [south, west, north, east] = initialBbox
      bounds.extend([west, south]).extend([east, north])
    } else {
      bounds.extend(GERMANY[0]).extend(GERMANY[1])
    }
    const m = new maplibregl.Map({
      container: el.current,
      // Added by `addControls`, in the language on screen.
      attributionControl: false,
      style: {
        version: 8,
        sources: Object.fromEntries(
          BLEND_STOPS.map((b, i) => [
            `base${i}`,
            { type: 'raster', tiles: [b.tiles], tileSize: 256, attribution: b.attribution },
          ]),
        ),
        layers: [
          { id: 'bg', type: 'background', paint: { 'background-color': '#e5e8ec' } },
          ...BLEND_STOPS.map((_, i) => ({
            id: `base${i}`,
            type: 'raster' as const,
            source: `base${i}`,
            layout: { visibility: basemapVisible(i, stopAt(basemapMix), BLEND_STOPS.length) ? 'visible' as const : 'none' as const },
            paint: {
              'raster-opacity': basemapOpacity(i, stopAt(basemapMix)),
              /**
               * Both fades off, or the dark background shows through the stack.
               *
               * Visibility is not animated but opacity is, and by default over 300 ms -- so a step
               * that hides the covered layer and takes the covering one to full opacity does the
               * first instantly and the second gradually, leaving a third of a second of
               * half-transparent map over the background. Coming back the other way, a layer being
               * shown again fades its tiles in from nothing and does it again.
               *
               * There is nothing to ease anyway: the slider is direct manipulation, and a
               * transition on it only makes the map lag the thumb.
               */
              'raster-opacity-transition': { duration: 0, delay: 0 },
              'raster-fade-duration': 0,
            },
          })),
        ],
      },
      bounds,
      // No padding when the view came from a link: the rectangle is the view, not a thing in it.
      fitBoundsOptions: { padding: initialBbox ? 0 : 40 },
      /**
       * A floor under the basemaps rather than a limit on the map.
       *
       * OpenStreetMap's tiles stop at z19 and answer 404 above it, so the stack that includes them
       * simply went blank where someone zoomed right in to place an anchor -- which is exactly when
       * they would. The orthophoto is a WMS and renders at any scale, but at 20 cm it is fully
       * resolved by z19 too, so nothing below this is anything but interpolation.
       */
      maxZoom: 19,
    })
    map.current = m
    /**
     * MapLibre swallows nothing but announces everything here: a tile that 404s, a source that
     * fails to load, a custom protocol handler that throws. Without a listener it writes to the
     * console and no further, so a basemap that is quietly serving nothing looks like a basemap
     * with nothing on it.
     */
    m.on('error', (e) => report('drawing the map', e.error ?? e))
    locateCtrl.current = new LocateControl(() => {
      const { locating: on, onLocate: set } = locateState.current
      flyToFix.current = !on
      set(!on)
    })
    m.addControl(new maplibregl.ScaleControl({ unit: 'metric' }), 'bottom-left')

    m.on('load', () => {
      // First, so every other overlay draws above it.
      const overlays = [installLoadingOverlay(m), installProbeOverlay(m), installHoverMarker(m)]
      removeOverlay.current = () => overlays.forEach((off) => off())

      m.addSource('heat', { type: 'geojson', data: emptyCollection })
      m.addLayer({
        id: 'heat',
        type: 'heatmap',
        source: 'heat',
        paint: {
          'heatmap-weight': ['get', 'weight'],
          // Weak from far out, where the blobs of half the country overlap into one flat wash.
          'heatmap-intensity': ['interpolate', ['linear'], ['zoom'], 5, 0.07, 7, 0.2, 9, 0.7, 11, 1.2, 16, 2.5],
          'heatmap-radius': ['interpolate', ['linear'], ['zoom'], 6, 6, 11, 16, 16, 60],
          // Faded out by the time individual lines are legible: past here the candidates
          // themselves are the better answer, and a red wash over them only obscures them. Zoom
          // rather than a scale in metres, so the exact hand-over shifts a little with window size.
          'heatmap-opacity': ['interpolate', ['linear'], ['zoom'], 12, 1, HEAT_UNTIL, 0],
          'heatmap-color': [
            'interpolate', ['linear'], ['heatmap-density'],
            0, 'rgba(0,0,0,0)',
            // Steep at the start, so that a single line in empty country is a mark and not a smudge.
            0.05, 'rgba(200,30,30,0.40)',
            0.12, 'rgba(210,32,32,0.60)',
            0.35, 'rgba(220,38,38,0.62)',
            0.65, 'rgba(239,68,68,0.62)',
            1, 'rgba(254,215,170,0.75)',
          ],
        },
      })

      /**
       * All sixteen state borders, always on.
       *
       * Not a debug view and not a filter. Every basemap here is a stack of state surveys, so what
       * is drawn changes at a state line everywhere in the country -- twenty-centimetre imagery to
       * Sentinel-2's ten metres, a one-metre relief to basemap.de's five. Without the border that
       * seam reads as a rendering fault; with it, it is a fact about who publishes what.
       *
       * Two layers, because the borders say two different things. Solid is a survey that answers
       * here at full quality, canopy included.
       * Dashed and fainter is terrain with an estimate of what stands on it: the same line, a
       * weaker promise. Which states are which is
       * read off the sources rather than listed here, so it cannot drift from them.
       *
       * Loaded rather than bundled, simplified by `npm run boundaries`. A failure is left silent,
       * which is the one place in this file that is right -- the border is context, and a map that
       * refuses to draw because it could not decorate itself would be worse than one without the
       * decoration.
       */
      m.addSource('borders', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
      })
      const measured: maplibregl.FilterSpecification =
        ['in', ['get', 'name'], ['literal', CANOPY_STATES]]
      m.addLayer({
        id: 'borders',
        type: 'line',
        source: 'borders',
        filter: measured,
        paint: { 'line-color': '#cbd5e1', 'line-width': 3, 'line-opacity': 0.55 },
      })
      m.addLayer({
        id: 'borders-terrain',
        type: 'line',
        source: 'borders',
        filter: ['!', measured],
        paint: {
          'line-color': '#cbd5e1',
          'line-width': 2,
          'line-opacity': 0.3,
          'line-dasharray': [3, 3],
        },
      })
      fetch(`${import.meta.env.BASE_URL}boundaries.json`)
        .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
        .then((geo: GeoJSON.FeatureCollection) => {
          ;(m.getSource('borders') as maplibregl.GeoJSONSource | undefined)?.setData(geo)
        })
        .catch((e: unknown) => report('loading boundaries.json', e))

      m.addSource('protected', { type: 'geojson', data: emptyCollection })
      m.addLayer({
        id: 'protected',
        type: 'fill',
        source: 'protected',
        paint: { 'fill-color': '#15803d', 'fill-opacity': 0.22 },
      })
      m.addLayer({
        id: 'protectedEdge',
        type: 'line',
        source: 'protected',
        paint: { 'line-color': '#15803d', 'line-width': 1.5, 'line-opacity': 0.8 },
      })

      // Under the lines, over everything else: it is context for the selected line, not a feature.
      m.addSource('band', { type: 'geojson', data: emptyCollection })
      m.addLayer({
        id: 'band',
        type: 'fill',
        source: 'band',
        paint: { 'fill-color': '#38bdf8', 'fill-opacity': 0.12 },
      })
      m.addLayer({
        id: 'bandEdge',
        type: 'line',
        source: 'band',
        paint: { 'line-color': '#38bdf8', 'line-width': 1, 'line-opacity': 0.5, 'line-dasharray': [3, 2] },
      })

      m.addSource('lines', { type: 'geojson', data: toGeoJson(visible) })
      m.addLayer({
        id: 'lines-hit',
        type: 'line',
        source: 'lines',
        minzoom: LINES_FROM,
        layout: { ...SPAN_CAPS },
        // Wider than it looks, because it does not look like anything: a finger is not a cursor,
        // and tapping a line is how a line gets read.
        paint: { 'line-color': '#000', 'line-opacity': 0, 'line-width': 24 },
      })
      m.addLayer({
        id: 'lines',
        type: 'line',
        source: 'lines',
        minzoom: LINES_FROM,
        layout: { ...SPAN_CAPS },
        paint: {
          'line-color': FOUND_COLOR,
          'line-width': lineWidth(emphasiseLinesRef.current ? 1 : 0),
          'line-opacity': lineOpacity(emphasiseLinesRef.current ? 1 : 0),
        },
      })

      /**
       * Where the device is, drawn last so nothing covers it.
       *
       * A dot and no accuracy ring: the ring would have to be a metre-radius circle, which means a
       * generated polygon and a redraw per zoom, and it would answer a question -- how good is this
       * fix -- that nobody is here to ask. What the dot is for is knowing which way to pan.
       */
      m.addSource('here', { type: 'geojson', data: emptyCollection })
      m.addLayer({
        id: 'here',
        type: 'circle',
        source: 'here',
        paint: {
          'circle-radius': 7,
          'circle-color': '#38bdf8',
          'circle-stroke-width': 2.5,
          'circle-stroke-color': '#f8fafc',
        },
      })

      m.addSource('saved', { type: 'geojson', data: emptyCollection })
      const isLine: maplibregl.ExpressionFilterSpecification = ['==', ['geometry-type'], 'LineString']
      const isDraft: maplibregl.ExpressionFilterSpecification = ['==', ['get', 'kind'], 'draft']
      const keptPaint: maplibregl.LineLayerSpecification['paint'] = {
        'line-color': ['case', ['get', 'lit'], '#facc15', KIND_COLOUR],
        'line-width': ['case', ['get', 'lit'], 5, ['get', 'working'], 3.5, 3],
        'line-opacity': ['case', ['get', 'lit'], 1, ['get', 'working'], 0.9, 0.75],
      }
      m.addLayer({
        id: 'saved', type: 'line', source: 'saved',
        filter: ['all', isLine, ['!', isDraft]],
        layout: { ...SPAN_CAPS },
        paint: keptPaint,
      })
      // Dashed for as long as it is not saved.
      m.addLayer({
        id: 'draft', type: 'line', source: 'saved',
        filter: ['all', isLine, isDraft],
        paint: { ...keptPaint, 'line-dasharray': [2, 1.2] },
      })
      // A spot is a few metres across, so zoomed out its lines are not seen at all. The circle
      // round them is, at its real size where that is big enough and at a minimum where it is not.
      // It fades out as it grows on screen, where the lines inside it are the thing to see.
      m.addLayer({
        id: 'saved-dot',
        type: 'circle',
        source: 'saved',
        filter: ['==', ['geometry-type'], 'Point'],
        paint: {
          'circle-radius': SPOT_RADIUS,
          'circle-color': ['case', ['get', 'lit'], '#facc15', KIND_COLOUR],
          'circle-stroke-width': 1.5,
          'circle-stroke-color': ['case', ['get', 'lit'], '#a16207', KIND_COLOUR],
          ...spotFading(mapScreen(m)),
        },
      })
      m.on('resize', () => {
        const fading = spotFading(mapScreen(m))
        m.setPaintProperty('saved-dot', 'circle-opacity', fading['circle-opacity'])
        m.setPaintProperty('saved-dot', 'circle-stroke-opacity', fading['circle-stroke-opacity'])
      })
      for (const id of ['saved', 'draft', 'saved-dot']) {
        m.on('click', id, (e) => {
          const f = e.features?.[0]
          if (f && spotClickable(m, f) && !placingRef.current.placing) {
            onOpenSavedRef.current(String(f.properties!.spot), id === 'saved-dot' ? null : Number(f.properties!.line))
          }
        })
        m.on('mousemove', id, (e) => {
          if (e.features?.some((f) => spotClickable(m, f))) m.getCanvas().style.cursor = 'pointer'
        })
        m.on('mouseleave', id, () => { m.getCanvas().style.cursor = '' })
      }

      // The planned line sits above the found ones: it is never filtered out, so it must never be
      // hidden behind them either.
      m.addSource('custom', { type: 'geojson', data: emptyCollection })
      m.addLayer({
        id: 'customCasing',
        type: 'line',
        source: 'custom',
        layout: { ...SPAN_CAPS },
        paint: { 'line-color': '#052e16', 'line-width': 8, 'line-opacity': 0.75 },
      })
      m.addLayer({
        id: 'custom',
        type: 'line',
        source: 'custom',
        layout: { ...SPAN_CAPS },
        paint: { 'line-color': '#22c55e', 'line-width': 3.5 },
      })
      m.addSource('customNoFall', { type: 'geojson', data: emptyCollection })
      m.addLayer({
        id: 'customNoFall',
        type: 'line',
        source: 'customNoFall',
        paint: { 'line-color': '#f59e0b', 'line-width': 3.5 },
      })
      for (const id of ['custom', 'customCasing']) {
        m.on('click', id, () => placingRef.current.placing || onSelectRef.current(PLANNED_ID))
        m.on('mouseenter', id, () => { m.getCanvas().style.cursor = 'pointer' })
        m.on('mouseleave', id, () => { m.getCanvas().style.cursor = '' })
      }

      // Anchor labels are DOM markers rather than a symbol layer: labelled text would need a
      // `glyphs` source in the style, and there is no reason to fetch a font for two letters.
      m.on('click', 'lines-hit', (e) => {
        const f = e.features?.[0]
        if (f && !placingRef.current.placing) onSelectRef.current(String(f.properties!.cid))
      })
      const openMenu = (e: maplibregl.MapMouseEvent) =>
        setMenu({ x: e.point.x, y: e.point.y, lat: e.lngLat.lat, lon: e.lngLat.lng })

      m.getCanvasContainer().addEventListener('pointerdown', (ev: PointerEvent) => {
        touching.current = ev.pointerType === 'touch'
      })

      m.on('click', (e) => {
        // Placing takes every click, a line under the pointer included: the point goes where the
        // finger went, not onto whatever happened to be drawn there.
        if (placingRef.current.placing) {
          placingRef.current.onPlace({ lat: e.lngLat.lat, lon: e.lngLat.lng })
          return
        }
        // Must include every selectable layer, or clicking one of them selects and then this
        // immediately deselects it again -- both handlers fire, and this one runs last.
        const hit = m.queryRenderedFeatures(e.point, {
          layers: ['lines-hit', 'custom', 'customCasing', 'saved', 'draft', 'saved-dot'].filter((id) => m.getLayer(id)),
        })
        if (hit.some((f) => spotClickable(m, f))) return setMenu(null)
        const dismissed = openRef.current || !!menuRef.current
        onSelectRef.current(null)
        setMenu(null)
        // With a finger there is no second button to ask for the menu with, so a tap on bare map
        // offers it -- but only a tap that had nothing else to do. While something is open or the menu
        // is already up, the tap means "close that", and answering it with a fresh menu would put
        // something back the moment the user asked for the screen to be clear.
        if (touching.current && !dismissed) openMenu(e)
      })
      m.on('contextmenu', openMenu)
      m.on('moveend', () => {
        const b = m.getBounds()
        onViewportRef.current([b.getSouth(), b.getWest(), b.getNorth(), b.getEast()], m.getZoom())
      })
      m.on('movestart', () => setMenu(null))

      m.on('mouseenter', 'lines-hit', () => { m.getCanvas().style.cursor = 'pointer' })
      m.on('mouseleave', 'lines-hit', () => { m.getCanvas().style.cursor = '' })

      setReady(true)
      // Publish the opening view, so the URL is shareable before the user touches anything.
      const b = m.getBounds()
      onViewportRef.current([b.getSouth(), b.getWest(), b.getNorth(), b.getEast()], m.getZoom())
    })
    // The window is not the only thing that sizes the map: the list of kept lines opens beside it.
    const sizing = new ResizeObserver(() => m.resize())
    sizing.observe(el.current)
    return () => {
      sizing.disconnect()
      removeOverlay.current?.()
      removeOverlay.current = null
      Object.values(anchorMarkers.current).forEach((mk) => mk?.remove())
      anchorMarkers.current = {}
      m.remove()
      map.current = null
      setReady(false)
    }
    // Deliberately built once and never rebuilt. Everything that arrives later -- the dataset, the
    // borders, every overlay -- is fed into sources that already exist, because tearing the map
    // down to take delivery would undo the point of showing it early.
  }, [])

  useEffect(() => {
    const remove = addControls(map.current!, locateCtrl.current!)
    // A map that is gone took its controls with it.
    return () => {
      if (map.current) remove()
    }
  }, [lang])

  useEffect(() => {
    const m = map.current
    if (!m || !ready) return
    const src = m.getSource('lines') as maplibregl.GeoJSONSource | undefined
    src?.setData(toGeoJson(visible))
  }, [visible, ready])

  useEffect(() => {
    const m = map.current
    if (!m || !ready) return
    const v = showLines ? 'visible' : 'none'
    for (const id of ['lines', 'lines-hit']) m.setLayoutProperty(id, 'visibility', v)
  }, [showLines, ready])

  useEffect(() => {
    const m = map.current
    if (!m || !ready) return
    const src = m.getSource('heat') as maplibregl.GeoJSONSource | undefined
    src?.setData(heatGeoJson(heat))
  }, [heat, ready])

  useEffect(() => {
    const m = map.current
    if (!m || !ready) return
    const src = m.getSource('protected') as maplibregl.GeoJSONSource | undefined
    src?.setData({ type: 'FeatureCollection', features: protectedAreas })
  }, [protectedAreas, ready])

  /**
   * Swelling and settling the found lines, a frame at a time.
   *
   * Eased from wherever it currently is rather than from zero, so pointing at the button and away
   * again quickly reverses mid-swell instead of snapping and starting over.
   */
  const emphasis = useRef(0)
  useEffect(() => {
    const m = map.current
    if (!m || !ready) return
    const target = emphasiseLines ? 1 : 0
    const from = emphasis.current
    if (from === target) return
    const started = performance.now()
    // The distance left to travel sets the duration, so a reversal is as quick as it is short.
    const span = Math.max(1, EMPHASIS_MS * Math.abs(target - from))
    let frame = 0
    const step = (now: number) => {
      const t = Math.min(1, (now - started) / span)
      // Ease in and out, so it starts and stops softly rather than at full speed.
      const eased = t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) * (1 - t)
      emphasis.current = from + (target - from) * eased
      m.setPaintProperty('lines', 'line-width', lineWidth(emphasis.current))
      m.setPaintProperty('lines', 'line-opacity', lineOpacity(emphasis.current))
      if (t < 1) frame = requestAnimationFrame(step)
    }
    frame = requestAnimationFrame(step)
    return () => cancelAnimationFrame(frame)
  }, [emphasiseLines, ready])

  useEffect(() => {
    const m = map.current
    if (!m || !ready) return
    const src = m.getSource('custom') as maplibregl.GeoJSONSource | undefined
    src?.setData(custom.a && custom.b ? lineFeature(custom.a, custom.b) : emptyCollection)
  }, [custom, ready])

  useEffect(() => {
    const m = map.current
    if (!m || !ready) return
    const [line, casing] = OPEN_COLOURS[whose]
    m.setPaintProperty('custom', 'line-color', line)
    m.setPaintProperty('customCasing', 'line-color', casing)
  }, [whose, ready])

  useEffect(() => {
    const m = map.current
    if (!m || !ready) return
    const src = m.getSource('customNoFall') as maplibregl.GeoJSONSource | undefined
    const { a, b } = custom
    if (!src) return
    if (!a || !b) {
      src.setData(emptyCollection)
      return
    }
    const at = (t: number) => [a.lon + (b.lon - a.lon) * t, a.lat + (b.lat - a.lat) * t]
    src.setData({
      type: 'Feature',
      properties: {},
      geometry: { type: 'MultiLineString', coordinates: noFall.map(([t0, t1]) => [at(t0), at(t1)]) },
    })
  }, [custom, noFall, ready])

  useEffect(() => {
    const m = map.current
    if (!m || !ready) return
    const src = m.getSource('saved') as maplibregl.GeoJSONSource | undefined
    src?.setData(savedFeatures(saved))
  }, [saved, ready])

  useEffect(() => {
    const m = map.current
    if (!m || !ready || !focus) return
    const [south, west, north, east] = focus.bbox
    // The side panel may have opened in the same render, and the map only notices on its next
    // frame: fitted before that, the spot would land off to one side of what is left of it.
    m.resize()
    const { covered } = focus
    if (covered !== undefined && inSight(m, focus.bbox, covered)) return
    // A fifth of the map round the spot on every side, so its lines are seen with their surroundings.
    const around = (mapScreen(m) / 5) * (1 - (covered ?? 0))
    const padding = { top: around + (covered ? SLIDER_ROOM : 0), left: around, right: around, bottom: around + m.getCanvas().clientHeight * (covered ?? 0) }
    m.fitBounds([[west, south], [east, north]], { padding, maxZoom: 17, duration: 800 })
  }, [focus, ready])

  /**
   * The location dot, and the one camera move it is allowed.
   *
   * Flown to on the first fix after the button is pressed, and not again -- a page that opens with
   * the location already on stays on the view it was opened for, and a watch
   * delivers a new position every few seconds and a map that recentres on each of them cannot be
   * panned away from. Counts as the user taking the camera, so a dataset arriving afterwards does
   * not fit itself over the top.
   */
  useEffect(() => {
    locateCtrl.current?.setState(!locating ? 'off' : fix ? 'on' : 'busy')
  }, [locating, fix])

  useEffect(() => {
    const m = map.current
    if (!m || !ready) return
    const src = m.getSource('here') as maplibregl.GeoJSONSource | undefined
    if (!fix) {
      src?.setData(emptyCollection)
      return
    }
    src?.setData({
      type: 'Feature',
      properties: {},
      geometry: { type: 'Point', coordinates: [fix.lon, fix.lat] },
    })
    if (!flyToFix.current) return
    flyToFix.current = false
    m.easeTo({ center: [fix.lon, fix.lat], zoom: Math.max(m.getZoom(), LINES_FROM + 2) })
  }, [fix, ready])

  useEffect(() => {
    if (ready) map.current!.getCanvas().style.cursor = placing ? 'crosshair' : ''
  }, [placing, ready])

  /** The band the planned line is measured across. */
  useEffect(() => {
    const m = map.current
    if (!m || !ready) return
    const src = m.getSource('band') as maplibregl.GeoJSONSource | undefined
    src?.setData(
      custom.a && custom.b ? bandFeature(custom.a, custom.b, params) : emptyCollection,
    )
  }, [custom, params, ready])

  /**
   * The two anchor handles of the planned line, a single placed point included.
   *
   * Created once and thereafter only repositioned. Recreating them would destroy the element the
   * browser is tracking the gesture on, which is what previously turned a drag into a series of
   * jumps.
   */
  useEffect(() => {
    const m = map.current
    if (!m || !ready) return

    for (const which of ['a', 'b'] as const) {
      const pt = custom[which]
      const existing = anchorMarkers.current[which]

      if (!pt) {
        existing?.remove()
        delete anchorMarkers.current[which]
        continue
      }
      if (existing) {
        // Never fight the pointer: while this end is being dragged the marker is authoritative.
        if (dragging.current !== which) existing.setLngLat([pt.lon, pt.lat])
        lockMarker(existing, editable)
        continue
      }

      const node = document.createElement('div')
      node.className = 'custom-marker'
      node.textContent = which.toUpperCase()
      const marker = new maplibregl.Marker({ element: node, draggable: true })
        .setLngLat([pt.lon, pt.lat])
        .addTo(m)
      const report = () => {
        const { lat, lng } = marker.getLngLat()
        onMoveAnchorRef.current(which, { lat, lon: lng })
      }
      marker.on('dragstart', () => {
        dragging.current = which
      })
      marker.on('drag', report)
      marker.on('dragend', () => {
        dragging.current = null
        report()
      })
      lockMarker(marker, editable)
      anchorMarkers.current[which] = marker
    }
  }, [custom, ready, editable, lang])

  useEffect(() => {
    const m = map.current
    if (!m || !ready) return
    const at = stopAt(basemapMix)
    BLEND_STOPS.forEach((_, i) => {
      const id = `base${i}`
      const visible = basemapVisible(i, at, BLEND_STOPS.length)
      m.setLayoutProperty(id, 'visibility', visible ? 'visible' : 'none')
      if (visible) m.setPaintProperty(id, 'raster-opacity', basemapOpacity(i, at))
    })
  }, [basemapMix, ready])

  return (
    <>
      <div id="map" ref={el} />
      {menu && (
        <div className="mapmenu" style={{ left: menu.x, top: menu.y }}>
          <button
            onClick={() => {
              onSetCustom('a', { lat: menu.lat, lon: menu.lon })
              setMenu(null)
            }}
          >
            {t('Set point A', 'Punkt A setzen')}
          </button>
          <button
            onClick={() => {
              onSetCustom('b', { lat: menu.lat, lon: menu.lon })
              setMenu(null)
            }}
          >
            {t('Set point B', 'Punkt B setzen')}
          </button>
          {canClear && (custom.a || custom.b) && (
            <button
              onClick={() => {
                onClearCustom()
                setMenu(null)
              }}
            >
              {t('Close line', 'Line schließen')}
            </button>
          )}
          <div className="coord">
            {menu.lat.toFixed(6)}, {menu.lon.toFixed(6)}
          </div>
        </div>
      )}
    </>
  )
}
