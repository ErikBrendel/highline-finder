import { reachable } from './hosts.js'
import { t } from './i18n.js'

/**
 * Which survey draws which state, as a list rather than as a stack.
 *
 * The basemap stacks are built from it, clipping each layer to its state's outline.
 *
 * Only the state-bounded layers are here. What covers the whole country -- Sentinel-2 under the
 * orthophotos, basemap.de under the reliefs -- is not a survey answering for its own ground and is
 * what a state having none of these falls back to.
 */

/**
 * A WMS anywhere, in the shape MapLibre's raster template needs. Transparent, so stacks work.
 *
 * `crs` because not every service admits to knowing Web Mercator by its current name. Saxony-Anhalt
 * advertises only `EPSG:900913`, the deprecated alias, and answers `InvalidCRS` to the modern one --
 * same projection, same bounding box numbers, different label.
 */
export const anyWms = (base: string, layer: string, crs = 'EPSG:3857') =>
  `${reachable(base)}${base.includes('?') ? '&' : '?'}SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap` +
  `&LAYERS=${layer}&STYLES=&CRS=${crs}&WIDTH=256&HEIGHT=256` +
  `&FORMAT=image/png&TRANSPARENT=true&BBOX={bbox-epsg-3857}`

/**
 * Who has to be named wherever a layer's pixels are shown.
 *
 * On the layer rather than in a list beside it, because the pixels now appear in two places: the
 * basemap, and the texture on the 3D view's ground. dl-de/by-2.0 and CC BY both require the credit
 * wherever the data is, and a second hand-kept list would be a second chance to forget one.
 */
export const LGB_ATTR = '&copy; GeoBasis-DE/LGB (dl-de/by-2.0)'
export const GEOSN_ATTR = '&copy; GeoBasis-DE/GeoSN (dl-de/by-2.0)'
export const LVERMGEO_ST_ATTR = '&copy; GeoBasis-DE/LVermGeo ST (dl-de/by-2.0)'
export const BKG_ATTR = '&copy; GeoBasis-DE/BKG (dl-de/by-2.0)'

export interface SurveyLayer {
  /** As named in states.json or countries.json. More than one where a survey answers for more than one. */
  states: string[]
  url: string
  /** The credit this survey's licence requires. */
  attr: string
  /** Grey this product renders flat ground at, where it is not the common one. See shadeMath. */
  baseline?: number
  /** How far its relief is scaled to match Brandenburg's. See shadeMath. */
  contrast?: number
  opaque?: boolean
  /** Whether it paints the ground outside its state white. See shadeMath. */
  whiteOutside?: boolean
  /** See `StackLayer`. */
  maxzoom?: number
  within?: string[]
}

const bbWms = (path: string, layer: string) =>
  anyWms(`https://isk.geobasis-bb.de/mapproxy/${path}/service/wms`, layer)

/**
 * Every state's orthophoto, at twenty centimetres or better.
 *
 * Mecklenburg-Vorpommern's comes from its archive, a layer per year of which each holds a part of the
 * state: the main service burns its credit into the corner of every tile.
 *
 * Order is not significant: no two of these overlap, and none is a fallback for another.
 */
export const ORTHO_SURVEYS: SurveyLayer[] = [
  { states: ['Brandenburg', 'Berlin'], url: bbWms('dop20c', 'bebb_dop20c'), attr: LGB_ATTR },
  {
    states: ['Sachsen'],
    url: anyWms('https://geodienste.sachsen.de/wms_geosn_dop-rgb/guest', 'sn_dop_020'),
    attr: GEOSN_ATTR,
  },
  {
    states: ['Sachsen-Anhalt'],
    url: anyWms(
      'https://geodatenportal.sachsen-anhalt.de/wss/service/ST_LVermGeo_DOP_WMS_OpenData/guest',
      'lsa_lvermgeo_dop20_2',
    ),
    attr: LVERMGEO_ST_ATTR,
  },
  {
    states: ['Nordrhein-Westfalen'],
    url: anyWms('https://www.wms.nrw.de/geobasis/wms_nw_dop', 'nw_dop_rgb'),
    attr: '&copy; GeoBasis-DE/NRW (dl-de/zero-2.0)',
  },
  {
    states: ['Bayern'],
    url: anyWms('https://geoservices.bayern.de/od/wms/dop/v1/dop20', 'by_dop20c'),
    attr: '&copy; Bayerische Vermessungsverwaltung (CC BY 4.0)',
  },
  {
    states: ['Baden-Württemberg'],
    url: anyWms(
      'https://owsproxy.lgl-bw.de/owsproxy/ows/WMS_INSP_BW_Orthofoto_DOP20',
      'OI.OrthoimageCoverage',
    ),
    attr: '&copy; LGL-BW (dl-de/by-2.0)',
  },
  {
    states: ['Niedersachsen'],
    url: anyWms('https://opendata.lgln.niedersachsen.de/doorman/noauth/dop_wms', 'ni_dop20'),
    attr: '&copy; GeoBasis-DE/LGLN (CC BY 4.0)',
  },
  {
    states: ['Thüringen'],
    url: anyWms('https://www.geoproxy.geoportal-th.de/geoproxy/services/DOP', 'th_dop'),
    attr: '&copy; GDI-Th (dl-de/by-2.0)',
    whiteOutside: true,
  },
  {
    states: ['Rheinland-Pfalz'],
    url: anyWms('https://geo4.service24.rlp.de/wms/rp_dop20.fcgi', 'rp_dop20'),
    attr: '&copy; GeoBasis-DE/LVermGeoRP (dl-de/by-2.0)',
  },
  {
    states: ['Schleswig-Holstein'],
    url: anyWms('https://dienste.gdi-sh.de/WMS_SH_DOP20col_OpenGBD', 'sh_dop20_rgb'),
    attr: '&copy; GeoBasis-DE/LVermGeo SH (CC BY 4.0)',
  },
  {
    states: ['Saarland'],
    url: anyWms('https://geoportal.saarland.de/freewms/dop2019', 'sl_dop2019'),
    attr: '&copy; LVGL-SL (dl-de/by-2.0)',
  },
  {
    states: ['Bremen'],
    url: anyWms('https://geodienste.bremen.de/wms_dop_lb', 'dop10_2025_HB'),
    attr: '&copy; Landesamt GeoInformation Bremen (CC BY 4.0)',
  },
  {
    states: ['Hamburg'],
    url: anyWms('https://geodienste.hamburg.de/wms_dop_zeitreihe_unbelaubt', 'dop_zeitreihe_unbelaubt'),
    attr: 'Freie und Hansestadt Hamburg, Landesbetrieb Geoinformation und Vermessung (dl-de/by-2.0)',
  },
  {
    states: ['Hessen'],
    url: anyWms('https://www.gds-srv.hessen.de/cgi-bin/lika-services/ogc-free-images.ows', 'he_dop_rgb'),
    attr: 'Geobasisdaten &copy; Hessische Verwaltung für Bodenmanagement und Geoinformation',
  },
  {
    states: ['Mecklenburg-Vorpommern'],
    url: anyWms('https://www.geodaten-mv.de/dienste/doparchiv_wms/service', 'rgb2023,rgb2024,rgb2025'),
    attr: '&copy; GeoBasis-DE/M-V (CC BY 4.0)',
  },
]

const tiles = (country: string[], url: string, attr: string): SurveyLayer => ({
  states: country,
  within: country,
  url,
  attr,
  maxzoom: 19,
  whiteOutside: country[0] !== 'Switzerland',
})

/** Lowest first: Switzerland's has pictures of its neighbours too, but worse ones than theirs. */
export const ORTHO_ABROAD: SurveyLayer[] = [
  tiles(
    ['Switzerland', 'Liechtenstein'],
    'https://wmts.geo.admin.ch/1.0.0/ch.swisstopo.swissimage/default/current/3857/{z}/{x}/{y}.jpeg',
    '&copy; swisstopo',
  ),
  tiles(
    ['France'],
    'https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=ORTHOIMAGERY.ORTHOPHOTOS&STYLE=normal' +
      '&TILEMATRIXSET=PM&FORMAT=image/jpeg&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}',
    'IGN &ndash; BD ORTHO (Licence Ouverte 2.0)',
  ),
  tiles(
    ['Austria'],
    'https://mapsneu.wien.gv.at/basemap/bmaporthofoto30cm/normal/google3857/{z}/{y}/{x}.jpeg',
    'Data source: <a href="https://basemap.at" target="_blank" rel="noreferrer">basemap.at</a> (CC BY 4.0)',
  ),
]

/**
 * The federal hillshade, under all of them and bounded by nothing.
 *
 * basemap.de's, from the DGM5, and the reason a line can now be planned in the Eifel against
 * something other than blank grey. Five metres a pixel against the states' one, so it is softer --
 * and a great deal better than nothing, which is what twelve states had before.
 *
 * It needs no rebasing at all: measured over five stretches of Brandenburg, from the Spreewald to
 * the Märkische Schweiz, it renders flat ground at exactly the same 195 and draws 1.16x the relief
 * for the same hillside. So it is the one layer here whose flat grey was nobody's decision, and
 * `contrast` is the whole of its correction.
 *
 * Chosen over `combshade`, which mixes slope shading in: that one sits at 253 and is a different
 * kind of picture, far too pale to read against any of the state products.
 */
export const FEDERAL_SHADE = {
  url: anyWms(
    'https://sgx.geodatenzentrum.de/wms_basemapde_schummerung',
    'de_basemapde_web_raster_hillshade',
  ),
  attr: BKG_ATTR,
  contrast: 0.86,
  /**
   * Germany, with a margin. Without it the layer is asked for every tile on earth, and zoomed out
   * to the whole world the service answers one of them with "Invalid BBOX" in XML.
   */
  bbox: [5.5, 47, 15.5, 55.2] as [number, number, number, number],
}

/**
 * The state reliefs that are sharper than the federal one, with what each has to be corrected by.
 *
 * Three, all at a metre. Saxony renders flat ground at 221 and about 1.9x Brandenburg's relief;
 * Saxony-Anhalt at 179 and about a third of it, from a DGM5 rather than a DGM1 and visibly coarser
 * at the border. Both are scaled back onto Brandenburg's, which is the survey the dataset is in.
 *
 * North Rhine-Westphalia's is deliberately absent despite being reachable, clean and sharper than
 * the federal layer. It renders flat ground at 128 with the full range either side of it, which the
 * rebase here cannot carry onto 195 without squashing one half and stretching the other: fitted, its
 * shadows land right and its highlights come out at half strength. Matching it properly needs a
 * contrast per half, which is a change to how every layer is described for the sake of one.
 * Mecklenburg-Vorpommern's is watermarked like its orthophoto.
 */
export const SHADE_SURVEYS: SurveyLayer[] = [
  { states: ['Brandenburg', 'Berlin'], url: bbWms('dgm', 'dgmshade'), attr: LGB_ATTR },
  {
    states: ['Sachsen'],
    url: anyWms('https://geodienste.sachsen.de/wms_geosn_hoehe/guest', 'relief'),
    attr: GEOSN_ATTR,
    baseline: 0xdd,
    contrast: 0.52,
  },
  {
    states: ['Sachsen-Anhalt'],
    url: anyWms(
      'https://geodatenportal.sachsen-anhalt.de/wss/service/ST_LVermGeo_DGM5_Relief_OpenData/guest',
      'lvermgeo_dgm5_schummerung',
      'EPSG:900913',
    ),
    attr: LVERMGEO_ST_ATTR,
    baseline: 0xb3,
    // The one factor that is resolution-dependent, since this is a DGM5 product against two DGM1
    // ones: measured 2.7 from ten metres a pixel out, rising as far as 6.6 at two, where it has
    // no detail left to show and the relief hardly matters. Fitted where relief is read.
    contrast: 3.05,
    opaque: true,
  },
]

/**
 * Sentinel-2, cloud-free, everywhere, under every orthophoto there is.
 *
 * The bottom of the imagery stack has to be imagery and not a map, or panning out of a surveyed
 * state turns the orthophoto view into something that looks like the OSM view beside it. Ten metres
 * a pixel against the surveys' twenty centimetres, so it is scenery rather than something to site
 * an anchor on -- but it is unmistakably the ground, which is the whole job down here. Openly
 * licensed and needs no key, which the federal orthophoto coverage does.
 *
 * Eighteen is where EOX stops holding tiles, though its capabilities advertise a matrix set down to
 * twenty-one. Past that it is blown up rather than asked. See `maxzoom` in stacked.ts.
 */
export const SENTINEL = {
  url: 'https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless-2020_3857/default/g/{z}/{y}/{x}.jpg',
  maxzoom: 18,
  attr:
    '<a href="https://s2maps.eu" target="_blank" rel="noreferrer">Sentinel-2 cloudless</a> by EOX ' +
    '(modified Copernicus Sentinel data 2020, CC BY 4.0)',
}

/** Every credit a set of layers owes, each named once however many layers carry it. */
export const creditsFor = (layers: { attr: string }[]): string =>
  [...new Set(layers.map((l) => l.attr))].join(' &middot; ')

/**
 * The same thing short enough for the corner of the 3D view.
 *
 * The full list is fifteen surveys long and would be most of the picture. It is one Escape away on
 * the map, where the licences' naming requirement is already met in full; this says whose pixels
 * these are and where the rest of the sentence is.
 */
export const imageryShort = () => t(
  'Imagery: state orthophotos \u00b7 Sentinel-2 cloudless by EOX',
  'Bilder: Orthofotos der Länder \u00b7 Sentinel-2 cloudless von EOX',
)
