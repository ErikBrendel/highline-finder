import { unzipSync } from 'fflate'
import { Grid } from '../shared/grid.js'
import { blitGeoTiff } from '../shared/geotiff.js'
import { fromGrid, tilesForBounds, toWgs84, utm32ToWgs84 } from '../shared/geo.js'
import { fromArchive } from './archive.js'
import { proxied } from './hosts.js'
import { nearState } from './coverage.js'
import { DEV_MODE } from './devMode.js'
import { report } from './report.js'
import { ask } from './servers.js'
import type { GeoTIFFImage } from 'geotiff'
import { fetchIfThere, partLayer, remoteImage, tileLayer, wcsLayer, windowLayer, type Layer } from './layers.js'

/**
 * Where the trees and roofs under a line come from. The ground is Mapterhorn's everywhere (ground.ts).
 *
 * Every state but one publishes a surface model a browser can be brought to read, but there is no one
 * service that serves all of them: they differ in protocol, in projection, in whether they wrap the
 * answer in a MIME envelope, and in whether they send CORS headers at all. So this is a list, tried in
 * order. Where none answers, the canopy map's estimate stands in, and the app says so.
 */
export interface Source {
  id: string
  /** Named wherever a figure measured from it is shown, as the licence requires. */
  attribution: string
  surface: Layer
  /** Whether it can be asked about this point at all, in EPSG:25833 metres. */
  covers(e: number, n: number): boolean
  /**
   * A LoD1 city model, where the survey publishes one a browser can read: what makes a roof
   * somewhere to stand rather than something tall in the surface model.
   */
  cityModel?: CityModel
}

export interface CityModel {
  /** Where it has buildings, as named in states.json; the source may answer for more. */
  states: string[]
  /** The zipped CityGML tiles touching a window. A tile with no buildings may not exist. */
  tiles(e0: number, n0: number, size: number): string[]
}

/* ------------------------------------------------------------------------------ survey services */

interface SurveySpec extends Omit<Source, 'covers'> {
  /**
   * The states whose outlines bound this survey, as named in states.json.
   *
   * A rough polygon rather than a box, because the boxes overlap badly: Brandenburg's takes in a
   * corner of Saxony-Anhalt, so a window over Halle was offered to Brandenburg first and declined
   * before the survey that holds it was asked. See coverage.ts.
   *
   * A list because a survey is not always one state. Berlin is a hole in Brandenburg's outline and
   * the same survey answers for both, so naming only Brandenburg would decline every window over
   * the city from the service that holds it.
   */
  states: string[]
}

const survey = ({ states, ...rest }: SurveySpec): Source => ({
  ...rest,
  covers(e, n) {
    const { lat, lon } = toWgs84(e, n)
    return states.some((name) => nearState(name, lon, lat))
  },
})

const BB_LOD1 = 'https://data.geobasis-bb.de/geobasis/daten/3d_gebaeude/lod1_gml'

/**
 * Brandenburg and Berlin. The city model is Brandenburg's alone;
 * Berlin publishes its own, and asking this one about the city is a 404 per kilometre.
 */
export const brandenburg = survey({
  id: 'bb',
  attribution: 'GeoBasis-DE/LGB, dl-de/by-2.0',
  states: ['Brandenburg', 'Berlin'],
  surface: wcsLayer({ url: 'https://isk.geobasis-bb.de/ows/bdom_wcs', coverage: 'bb_bdom', grid: 'utm33' }),
  cityModel: {
    states: ['Brandenburg'],
    tiles: (e0, n0, size) =>
      tilesForBounds(e0, n0, e0 + size, n0 + size).map((t) => `${BB_LOD1}/lod1_${t}.zip`),
  },
})

/**
 * Saxony-Anhalt, which publishes in zone 32.
 *
 * Halle sits at 11.97 degrees east, a few kilometres the wrong side of the zone line, so this is
 * the case the reprojection in layers.ts exists for. Its INSPIRE service is read through the proxy, since
 * it sends its CORS header twice; the download portal has none at all.
 */
export const sachsenAnhalt = survey({
  id: 'st',
  attribution: 'GeoBasis-DE/LVermGeo ST, dl-de/by-2.0',
  states: ['Sachsen-Anhalt'],
  surface: wcsLayer({
    url: proxied('st', '/ows_INSPIRE_LVermGeo_ATKIS_EL_DOM_WCS'),
    coverage: 'Coverage1',
    grid: 'utm32',
  }),
})

/**
 * North Rhine-Westphalia, the fastest of them and the furthest from home.
 *
 * Aachen is nine degrees west of zone 33's central meridian, which is where `pointScale` earns its
 * keep -- see geo.ts. Everything else here is ordinary: a plain WCS in zone 32, a bare TIFF with no
 * MIME envelope, and a 256 m window in about half a second, against two to three for Brandenburg.
 *
 * It also publishes `nw_ndom`, the surface model already differenced against the terrain and at
 * half a metre. Not used: this app subtracts the two itself everywhere else, and a source that
 * arrived pre-differenced at twice the resolution would be a second definition of canopy to keep
 * in step with the first for no measurement gained.
 */
export const nordrheinWestfalen = survey({
  id: 'nw',
  attribution: 'GeoBasis-DE/NRW, dl-de/zero-2.0',
  states: ['Nordrhein-Westfalen'],
  surface: wcsLayer({ url: 'https://www.wcs.nrw.de/geobasis/wcs_nw_dom', coverage: 'nw_dom', grid: 'utm32' }),
})

/** Mecklenburg-Vorpommern, which publishes in zone 33 and needs no carrying across. */
export const mecklenburgVorpommern = survey({
  id: 'mv',
  attribution: 'GeoBasis-DE/M-V, dl-de/by-2.0',
  states: ['Mecklenburg-Vorpommern'],
  surface: wcsLayer({ url: 'https://www.geodaten-mv.de/dienste/dom_wcs', coverage: 'mv_dom1', grid: 'utm33' }),
})

/* ------------------------------------------------------------------------------ Saxony */

const SN_SHARE = { dom1: 'S6wwnFwX7882sZm', lod1: 'f6p5WLkLtJFef9b' } as const
const SN_TILE = 2000

/** Every GeoTIFF in a zipped tile. False where there is no tile by that name, past the state line. */
async function unzipInto(url: string, into: Grid): Promise<boolean> {
  const zip = await fetchIfThere(url)
  if (!zip) return false
  const files = Object.values(unzipSync(new Uint8Array(zip), { filter: (f) => f.name.endsWith('.tif') }))
  if (!files.length) throw new Error(`no GeoTIFF in ${url}`)
  for (const tif of files) await blitGeoTiff(tif.slice().buffer, into)
  return true
}

/**
 * Saxony, which publishes its models as open data and will not let a browser read them.
 *
 * GeoSN hands out 2 km tiles as zips from its GeoCloud, which sends no CORS header and cannot be
 * made to -- their words, with the suggestion to proxy it, which is what hosts.ts does.
 *
 * Already in zone 33, so a tile is copied rather than carried across. The surface model is 1 m
 * LiDAR, where Brandenburg's is 0.2 m photogrammetry: it sees through small gaps in a crown that
 * bDOM bridges, so canopy figures here run a little lower for the same wood.
 */
export const sachsen = survey({
  id: 'sn',
  attribution: 'GeoSN, dl-de/by-2-0',
  states: ['Sachsen'],
  surface: tileLayer({
    name: 'sn-dom1',
    grid: 'utm33',
    side: SN_TILE,
    read: (e, n, into) =>
      unzipInto(
        proxied('sn', `/public.php/dav/files/${SN_SHARE.dom1}/dom1_33${e / 1000}_${n / 1000}_2_sn_tiff.zip`),
        into,
      ),
  }),
  // Same tiling. A city tile is about 1 MB zipped and 24 MB of GML, which parses in a tenth of a second.
  cityModel: {
    states: ['Sachsen'],
    tiles(e0, n0, size) {
      const out: string[] = []
      for (let e = Math.floor(e0 / SN_TILE) * SN_TILE; e < e0 + size; e += SN_TILE) {
        for (let n = Math.floor(n0 / SN_TILE) * SN_TILE; n < n0 + size; n += SN_TILE) {
          out.push(proxied('sn', `/public.php/dav/files/${SN_SHARE.lod1}/lod1_33${e / 1000}_${n / 1000}_2_sn_citygml.zip`))
        }
      }
      return out
    },
  },
})

/* ------------------------------------------------------------------------------ surveys publishing files */

/**
 * Lower Saxony: square kilometres on object storage a browser may read, named with the year each was
 * flown. Its catalogue is asked for the name, and lists several where a tile was flown again.
 */
export const niedersachsen = survey({
  id: 'ni',
  attribution: 'GeoBasis-DE/LGLN, CC BY 4.0',
  states: ['Niedersachsen'],
  surface: tileLayer({
    name: 'ni-dom1',
    grid: 'utm32',
    side: 1000,
    async read(e, n, into) {
      const { lat, lon } = utm32ToWgs84(e + 500, n + 500)
      const catalogue = 'https://dom.stac.lgln.niedersachsen.de/collections/dom1/items'
      const res = await ask(`${catalogue}?bbox=${lon},${lat},${lon + 1e-6},${lat + 1e-6}&limit=20`)
      const { features } = (await res.json()) as { features: { id: string; assets: Record<string, { href: string }> }[] }
      const newest = features
        .filter((f) => f.id.startsWith(`dom1_32_${e / 1000}_${n / 1000}_`))
        .sort((a, b) => b.id.localeCompare(a.id))[0]
      const tif = newest && (await fetchIfThere(newest.assets['dom1-tif']!.href))
      if (!tif) return false
      await blitGeoTiff(tif, into)
      return true
    },
  }),
})

const RP_OLDEST = 2022
/** The year that was right last, tried first: a quarter of the state is flown at a time. */
let rpYear = new Date().getFullYear()

async function rpSurface(e: number, n: number): Promise<GeoTIFFImage | null> {
  const years = new Set([rpYear])
  for (let year = new Date().getFullYear(); year >= RP_OLDEST; year--) years.add(year)
  for (const year of years) {
    const image = await remoteImage(
      `https://geobasis-rlp.de/data/dom1/current/tif/dom1_32_${e}_${n}_1_rp_${year}.tif`,
    )
    if (!image) continue
    rpYear = year
    return image
  }
  return null
}

let rpSearch: Promise<unknown> = Promise.resolve()

/**
 * Rhineland-Palatinate: square kilometres named with their year, which has to be tried out, one tile
 * after the other so that the first finds it for the rest. The server is slow and often overloaded,
 * so files are read in parts.
 */
export const rheinlandPfalz = survey({
  id: 'rp',
  attribution: 'GeoBasis-DE/LVermGeoRP, dl-de/by-2.0',
  states: ['Rheinland-Pfalz'],
  surface: partLayer('rp-dom1', (e, n) => {
    const image = rpSearch.then(() => rpSurface(e, n))
    rpSearch = image.catch(() => {})
    return image
  }),
})

/** Hesse, a plain WCS that refuses any request carrying a browser's Origin header, hence the proxy. */
export const hessen = survey({
  id: 'he',
  attribution: 'HVBG, dl-de/zero-2.0',
  states: ['Hessen'],
  surface: wcsLayer({ url: proxied('he', '/raster/dom1/ows'), coverage: 'dom1', grid: 'utm32', axes: ['E', 'N'] }),
})

/** Baden-Württemberg: 2 km tiles of four GeoTIFFs in a ZIP. */
export const badenWuerttemberg = survey({
  id: 'bw',
  attribution: 'LGL, www.lgl-bw.de, dl-de/by-2.0',
  states: ['Baden-Württemberg'],
  surface: tileLayer({
    name: 'bw-dom1',
    grid: 'utm32',
    side: 2000,
    origin: [1000, 0],
    read: (e, n, into) => unzipInto(proxied('bw', `/data/dom1/dom1_32_${e / 1000}_${n / 1000}_2_bw.zip`), into),
  }),
})

/** Thuringia: square kilometres, each a ZIP with the same heights as GeoTIFF and as text. */
export const thueringen = survey({
  id: 'th',
  attribution: 'GDI-Th, CC BY 4.0',
  states: ['Thüringen'],
  surface: tileLayer({
    name: 'th-dom1',
    grid: 'utm32',
    side: 1000,
    read: (e, n, into) =>
      unzipInto(
        proxied('th', `/hoehendaten/DOM/dom_2020-2025/dom1_32_${e / 1000}_${n / 1000}_1_th_2020-2025.zip`),
        into,
      ),
  }),
})

/** Bavaria: 0.2 m tiles of 48 MB per square kilometre, which is why they are read in parts. */
export const bayern = survey({
  id: 'by',
  attribution: 'Bayerische Vermessungsverwaltung, CC BY 4.0',
  states: ['Bayern'],
  surface: partLayer('by-dom20', (e, n) => remoteImage(proxied('by', `/a/dom20/DOM/32${e}_${n}_20_DOM.tif`))),
})

/** The surface model of a survey that publishes a whole city or district as one ZIP. */
const archiveLayer = (
  name: string,
  archives: string[],
  file: (eKm: number, nKm: number) => string,
  put: (bytes: Uint8Array, into: Grid) => Promise<void> | void,
  floor?: number,
): Layer =>
  tileLayer({
    name,
    grid: 'utm32',
    side: 1000,
    floor,
    async read(e, n, into) {
      for (const archive of archives) {
        const bytes = await fromArchive(archive, file(e / 1000, n / 1000))
        if (!bytes) continue
        await put(bytes, into)
        return true
      }
      return false
    },
  })

const putGeoTiff = (bytes: Uint8Array, into: Grid) => blitGeoTiff(bytes.slice().buffer, into)

export const hamburg = survey({
  id: 'hh',
  attribution: 'Freie und Hansestadt Hamburg, LGV, dl-de/by-2.0',
  states: ['Hamburg'],
  surface: archiveLayer(
    'hh-dom1',
    [proxied('hh', '/opendata/Digitales_Hoehenmodell_bDOM/dom1_hh_2022-11-21.zip')],
    (e, n) => `dom1_32_${e}_${n}_1_hh_2022.tif`,
    putGeoTiff,
  ),
})

const SL_SHARE = 'NK8ndP55qAqGEZD'
const SL_DISTRICTS = ['MZG', 'NK', 'SB', 'SLS', 'SPK', 'WND']

export const saarland = survey({
  id: 'sl',
  attribution: 'GeoBasis DE/LVGL-SL (2025), dl-de/by-2.0',
  states: ['Saarland'],
  surface: archiveLayer(
    'sl-dom1',
    SL_DISTRICTS.map((district) =>
      proxied('sl', `/cloud/public.php/dav/files/${SL_SHARE}/OD_DOM1_2025_tif_LK/DOM1_tif_${district}_EPSG-25832_Entstehung-2025.zip`),
    ),
    (e, n) => `dom1_32_${e}_${n}_1_sl_2025.tif`,
    putGeoTiff,
    // The survey holds a few patches at 0 m, and no ground in the state is below 137.
    100,
  ),
})

/** Bremen and Bremerhaven, a line of text for every square metre. */
export const bremen = survey({
  id: 'hb',
  attribution: 'Landesamt GeoInformation Bremen, CC BY 4.0',
  states: ['Bremen'],
  surface: archiveLayer(
    'hb-dom1',
    ['2017_HB', '2015_BHV'].map((city) =>
      proxied('hb', `/inspire/download/DOM/data/Gitternetz_DOM1_${city}_ASCII_XYZ.zip`),
    ),
    (e, n) => `dom1_32${e}_${n}_1_hb.xyz`,
    putPoints,
  ),
})

/** Lines of `east north height`, east with the zone in front of it in some files. Exported for its test. */
export function putPoints(text: Uint8Array, into: Grid): void {
  const line = [0, 0, 0]
  let field = 0
  let value = 0
  let scale = 0
  let sign = 1
  const endField = () => {
    if (field < 3) line[field] = sign * value
    field++
    value = 0
    scale = 0
    sign = 1
  }
  for (let i = 0; i <= text.length; i++) {
    const c = i < text.length ? text[i]! : 10
    if (c >= 48 && c <= 57) {
      if (scale) {
        value += (c - 48) * scale
        scale /= 10
      } else value = value * 10 + c - 48
    } else if (c === 46) scale = 0.1
    else if (c === 45) sign = -1
    else if (c === 32) endField()
    else if (c === 10) {
      endField()
      const col = Math.floor((line[0]! % 1e6) - into.e0)
      const row = into.h - 1 - Math.floor(line[1]! - (into.n1 - into.h))
      if (field === 3 && col >= 0 && col < into.w && row >= 0 && row < into.h) into.data[row * into.w + col] = line[2]!
      field = 0
    }
  }
}

/* ------------------------------------------------------------------------------ other countries */

/** IGN serves its heights as a WMS picture. Where a tile is not out yet, every cell is a hole. */
const france = survey({
  id: 'fr',
  attribution: 'IGN &ndash; LiDAR HD (Licence Ouverte 2.0)',
  states: ['France'],
  surface: windowLayer({
    grid: 'lambert93',
    url: ([minE, minN, maxE, maxN]) =>
      'https://data.geopf.fr/wms-r/wms?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap' +
      '&LAYERS=IGNF_LIDAR-HD_MNS_ELEVATION.ELEVATIONGRIDCOVERAGE.LAMB93&STYLES=&FORMAT=image/geotiff&CRS=EPSG:2154' +
      `&BBOX=${minE},${minN},${maxE},${maxN}&WIDTH=${maxE - minE}&HEIGHT=${maxN - minN}`,
  }),
})

const SWISS_TILES = 'https://data.geo.admin.ch/api/stac/v1/collections/ch.swisstopo.swisssurface3d-raster/items'
const swissFiles = new Map<string, Promise<string | undefined>>()

/** The newest file of a square kilometre. Its name holds the year, so the catalogue is asked for it. */
function swissFile(e: number, n: number): Promise<string | undefined> {
  const tile = `_${e}-${n}`
  let job = swissFiles.get(tile)
  if (job) return job
  const { lat, lon } = toWgs84(...fromGrid('lv95', e * 1000 + 500, n * 1000 + 500))
  job = ask(`${SWISS_TILES}?bbox=${lon},${lat},${lon + 1e-6},${lat + 1e-6}&limit=20`)
    .then((res) => res.json() as Promise<{ features: { id: string; assets: Record<string, { href: string }> }[] }>)
    .then(({ features }) => {
      const newest = features.filter((f) => f.id.endsWith(tile)).sort((a, b) => b.id.localeCompare(a.id))[0]
      return newest && Object.values(newest.assets).find((a) => a.href.endsWith('.tif'))?.href
    })
  job.catch(() => swissFiles.delete(tile))
  swissFiles.set(tile, job)
  return job
}

/** Without power lines and masts, which swisstopo takes out. */
const switzerland = survey({
  id: 'ch',
  attribution: '&copy; swisstopo',
  states: ['Switzerland', 'Liechtenstein'],
  surface: partLayer(
    'ch-dom',
    async (e, n) => {
      const url = await swissFile(e, n)
      return url ? remoteImage(url) : null
    },
    { grid: 'lv95' },
  ),
})

/** Files of 50 km, named by their corner. The edition is part of the address. */
const austria = survey({
  id: 'at',
  attribution: 'BEV, ALS-DSM (CC BY 4.0)',
  states: ['Austria'],
  surface: partLayer(
    'at-dsm',
    (e, n) => {
      const corner = (km: number) => `${Math.floor(km / 50) * 50}000`
      return remoteImage(
        `https://data.bev.gv.at/download/ALS/DSM/20250915/ALS_DSM_CRS3035RES50000mN${corner(n)}E${corner(e)}.tif`,
      )
    },
    // Its cells are centred on whole metres.
    { grid: 'laea', origin: [0.5, 0.5] },
  ),
})

const england = survey({
  id: 'en',
  attribution: '&copy; Environment Agency copyright and/or database right 2022. All rights reserved. (OGL v3)',
  states: ['England'],
  surface: wcsLayer({
    url: 'https://environment.data.gov.uk/spatialdata/lidar-composite-digital-surface-model-first-return-dsm-1m/wcs',
    coverage: 'df4e3ec3-315e-48aa-aaaf-b5ae74d7b2bb__Lidar_Composite_Elevation_FZ_DSM_1m',
    grid: 'bng',
    axes: ['E', 'N'],
    outside: 500,
  }),
})

const wales = survey({
  id: 'wa',
  attribution: '&copy; Welsh Government (OGL v3)',
  states: ['Wales'],
  surface: partLayer(
    'wa-dsm',
    () => remoteImage('https://dmwproductionblob.blob.core.windows.net/cogs/lidar/wales_dsm_32bit_cog.tif'),
    { grid: 'bng' },
  ),
})

const norway = survey({
  id: 'no',
  attribution: '&copy; Kartverket (CC BY 4.0)',
  states: ['Norway'],
  surface: windowLayer({
    grid: 'utm33',
    url: ([minE, minN, maxE, maxN]) =>
      'https://wcs.geonorge.no/skwms1/wcs.hoyde-dom-nhm-25833?SERVICE=WCS&VERSION=1.0.0&REQUEST=GetCoverage' +
      '&COVERAGE=nhm_dom_topo_25833&CRS=EPSG:25833&FORMAT=GeoTIFF' +
      `&BBOX=${minE},${minN},${maxE},${maxN}&WIDTH=${maxE - minE}&HEIGHT=${maxN - minN}`,
  }),
})

const ABROAD: Source[] = [france, switzerland, austria, england, wales, norway]

/**
 * Around a border several cover the same window, and each is asked for what the ones before it left
 * empty. The small states come before the ones around them, whose margin reaches across all of them.
 */
export const SOURCES: Source[] = [
  brandenburg,
  sachsenAnhalt,
  nordrheinWestfalen,
  mecklenburgVorpommern,
  sachsen,
  hamburg,
  bremen,
  saarland,
  niedersachsen,
  rheinlandPfalz,
  hessen,
  badenWuerttemberg,
  thueringen,
  bayern,
  ...(DEV_MODE ? ABROAD : []),
]

/**
 * Which survey last answered for a square kilometre, so a second window there starts with it.
 *
 * Planning happens in one place at a time: a drag crosses a dozen windows inside the same few
 * square kilometres, and near a border without this every one of them would re-ask the surveys
 * that declined the first.
 */
const answeredHere = new Map<string, string>()

const areaKey = (e: number, n: number) => `${Math.floor(e / 1000)}_${Math.floor(n / 1000)}`

/** The sources to try for a point, best guess first. */
function sourcesFor(e: number, n: number): Source[] {
  const able = SOURCES.filter((s) => s.covers(e, n))
  const known = answeredHere.get(areaKey(e, n))
  const first = able.find((s) => s.id === known)
  return first ? [first, ...able.filter((s) => s !== first)] : able
}

/** Remembers what worked, for the windows either side of this one. */
const noteAnswered = (e: number, n: number, source: Source): void => {
  answeredHere.set(areaKey(e, n), source.id)
}

/** The survey asked first about the trees at a point, or null where they can only be estimated. */
export const sourceFor = (e: number, n: number): Source | null =>
  SOURCES.find((s) => s.covers(e, n)) ?? null

/** How much of a window may lack a value before another source is asked for the rest. */
export const HOLES = 0.01

/**
 * Fills a square of 1 m cells with as many surveys' surface models as that takes, and returns those
 * that had some of it. What kept the others from answering goes into `refusals`.
 */
export async function readSurface(surface: Grid, refusals: unknown[] = []): Promise<Source[]> {
  const { e0, n1, w: size, data } = surface
  const n0 = n1 - size
  const mid = { e: e0 + size / 2, n: n0 + size / 2 }
  const used: Source[] = []
  let empty = data.length
  for (const source of sourcesFor(mid.e, mid.n)) {
    // Fresh per attempt, so a survey that failed half way is not credited with what it left behind.
    const into = Grid.filled(size, size, e0, n1, 1)
    try {
      if (!(await source.surface.fill(e0, n0, size, into))) continue
    } catch (e) {
      report(`fetching the surface model at ${e0},${n0} from ${source.id}`, e)
      refusals.push(e)
      continue
    }
    const before = empty
    for (let i = 0; i < data.length; i++) {
      if (!Number.isNaN(data[i]!) || Number.isNaN(into.data[i]!)) continue
      data[i] = into.data[i]!
      empty--
    }
    // A service asked about ground outside its state does not always say so. Brandenburg's
    // answers a window over Leipzig with a polite raster of nothing.
    if (empty === before) continue
    if (before === data.length) noteAnswered(mid.e, mid.n, source)
    used.push(source)
    if (empty <= data.length * HOLES) break
  }
  return used
}
