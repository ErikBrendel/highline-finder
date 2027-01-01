import type { Bbox } from './inView.js'
import { useEffect, useMemo, useRef, useState } from 'react'
import * as maplibregl from 'maplibre-gl'
import type { Map as MlMap } from 'maplibre-gl'
import type { Params } from '../shared/types.js'
import type { FoundLine } from '../shared/foundLines.js'
import { t, useLang } from './i18n.js'
import { report } from './report.js'
import {
  BLEND_STOPS, EMPHASIS_MS, LINES_FROM, basemapOpacity, basemapVisible, dataAttribution, lineOpacity, lineWidth,
  osmAttr, stopAt,
} from './mapStyle.js'
import { PLANNED_ID } from '../shared/plan.js'
import type { HeatSpot } from './heat.js'
import { areasUnder, type ProtectedArea } from '../shared/protectedAreas.js'
import { AreaList } from './AreaList.js'
import type { CustomPoints, LatLon } from './planPoints.js'
import type { Fix } from './locate.js'
import { LocateControl } from './locateControl.js'
import { installLoadingOverlay } from './loadingOverlay.js'
import { installProbeOverlay } from './probeOverlay.js'
import { installHoverMarker } from './hoverMarker.js'
import {
  bandFeature, emptyCollection, heatGeoJson, lineFeature, noFallFeature, savedFeatures, toGeoJson, type SavedDrawn,
} from './mapFeatures.js'
import { addLayers, mapScreen, OPEN_COLOURS, spotClickable } from './mapLayers.js'


/** As wide as `.mapmenu` in styles.css may get. */
const MENU_W = 270

/** Beside the pointer, and wholly on the map. */
const menuPlace = ({ x, y }: { x: number; y: number }, { clientWidth, clientHeight }: HTMLElement) => ({
  left: Math.max(0, Math.min(x, clientWidth - MENU_W)),
  ...(y > clientHeight / 2 ? { bottom: clientHeight - y } : { top: y }),
})

/** Where a visit without a view in its link starts: all of Germany, south-west and north-east. */
const GERMANY: [[number, number], [number, number]] = [
  [5.87, 47.27],
  [15.04, 55.06],
]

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

function lockMarker(marker: maplibregl.Marker, editable: boolean) {
  marker.setDraggable(editable)
  const node = marker.getElement()
  node.dataset.editing = String(editable)
  node.title = editable
    ? t('Drag to move this anchor', 'Ziehen, um diesen Anker zu verschieben')
    : t('Edit the line to move this anchor', 'Line bearbeiten, um diesen Anker zu verschieben')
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
  const areasRef = useRef(protectedAreas)
  areasRef.current = protectedAreas
  const menuAreas = menu ? areasUnder(protectedAreas, menu, menu) : []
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

      addLayers(m)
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
        // A click into a protected area asks what it is, and the menu says so.
        const at = { lat: e.lngLat.lat, lon: e.lngLat.lng }
        if (!dismissed && (touching.current || areasUnder(areasRef.current, at, at).length)) openMenu(e)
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

  /** Hands a source what it draws, now and whenever that changes. */
  const useFed = (source: string, data: GeoJSON.GeoJSON) =>
    useEffect(() => {
      if (ready) map.current!.getSource<maplibregl.GeoJSONSource>(source)!.setData(data)
    }, [data, ready])
  useFed('lines', useMemo(() => toGeoJson(visible), [visible]))
  useFed('heat', useMemo(() => heatGeoJson(heat), [heat]))
  useFed('protected', useMemo(() => ({ type: 'FeatureCollection', features: protectedAreas }), [protectedAreas]))
  useFed('custom', useMemo(() => (custom.a && custom.b ? lineFeature(custom.a, custom.b) : emptyCollection), [custom]))
  useFed('saved', useMemo(() => savedFeatures(saved), [saved]))
  useFed('band', useMemo(() => (custom.a && custom.b ? bandFeature(custom.a, custom.b, params) : emptyCollection), [custom, params]))
  useFed('customNoFall', useMemo(() => noFallFeature(custom, noFall), [custom, noFall]))

  useEffect(() => {
    const m = map.current
    if (!m || !ready) return
    const v = showLines ? 'visible' : 'none'
    for (const id of ['lines', 'lines-hit']) m.setLayoutProperty(id, 'visibility', v)
  }, [showLines, ready])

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
    const [line, casing] = OPEN_COLOURS[whose]
    m.setPaintProperty('custom', 'line-color', line)
    m.setPaintProperty('customCasing', 'line-color', casing)
  }, [whose, ready])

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
        <div className="mapmenu" style={menuPlace(menu, el.current!)}>
          {menuAreas.length > 0 && <div className="areas"><AreaList areas={menuAreas} /></div>}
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
