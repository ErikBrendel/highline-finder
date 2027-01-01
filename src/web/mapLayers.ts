import type * as maplibregl from 'maplibre-gl'
import { DEV_MODE } from './devMode.js'
import { emptyCollection } from './mapFeatures.js'
import {
  CANOPY_STATES, FOUND_COLOR, HEAT_UNTIL, LINES_FROM, MINE_COLOR, PUBLIC_COLOR, SPAN_CAPS, lineOpacity, lineWidth,
} from './mapStyle.js'
import { report } from './report.js'

/** Everything of one's own is in the one colour, a shared spot's lines violet until they are saved. */
const KIND_COLOUR: maplibregl.ExpressionSpecification = ['match', ['get', 'kind'], 'shared', '#a78bfa', 'public', PUBLIC_COLOR, MINE_COLOR]

/** The open line and its casing, by whose it is. */
export const OPEN_COLOURS = {
  other: ['#22c55e', '#052e16'],
  mine: [MINE_COLOR, '#14124a'],
  public: [PUBLIC_COLOR, '#083344'],
} as const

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

export const mapScreen = (m: maplibregl.Map) => Math.min(m.getCanvas().clientWidth, m.getCanvas().clientHeight)

/** Once a circle starts to fade, the lines inside it are what is clicked, not the circle. */
export const spotClickable = (m: maplibregl.Map, f: maplibregl.MapGeoJSONFeature) =>
  f.layer.id !== 'saved-dot' ||
  2 * Math.max(SPOT_MIN_RADIUS, Number(f.properties.r0) * 2 ** m.getZoom()) < SPOT_FADE_FROM * mapScreen(m)

/** Every source and layer over the basemaps, lowest first. The sources start empty. */
export function addLayers(m: maplibregl.Map) {
  // See `npm run uncovered`. Without the file the map is only less clear, so nothing waits for it.
  m.addSource('uncovered', { type: 'geojson', data: new URL(`${import.meta.env.BASE_URL}uncovered${DEV_MODE ? '-dev' : ''}.json`, location.href).href })
  m.addLayer({
    id: 'uncovered',
    type: 'fill',
    source: 'uncovered',
    paint: { 'fill-color': '#0f172a', 'fill-opacity': 0.5 },
  })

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

  m.addSource('lines', { type: 'geojson', data: emptyCollection })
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
      'line-width': lineWidth(0),
      'line-opacity': lineOpacity(0),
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
}
