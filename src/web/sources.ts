import { unzipSync } from 'fflate'
import type { Grid } from '../shared/grid.js'
import { blitGeoTiff } from '../shared/geotiff.js'
import { tilesForBounds, toWgs84, utm32ToWgs84, zoneOf } from '../shared/geo.js'
import { fromArchive } from './archive.js'
import { readCached, writeCached } from './tileCache.js'
import { proxied } from './hosts.js'
import { nearState } from './coverage.js'
import type { GeoTIFFImage } from 'geotiff'
import { fetchIfThere, partLayer, remoteImage, tileLayer, wcsLayer, type Layer } from './layers.js'

/**
 * Where the elevation under a hand-planned line comes from.
 *
 * The pipeline is Berlin and Brandenburg and stays there. This is only about the planner: someone
 * who wants to know whether a gap near Leipzig would take a line should be able to place two points
 * and get a real measurement, without a hundred thousand candidate lines having been searched for
 * first.
 *
 * Every German state publishes a 1 m terrain model as open data, but there is no one service that
 * serves all of them -- the federal DGM1 coverage is licensed rather than open, and the state
 * services differ in protocol, in projection, in whether they wrap the answer in a MIME envelope,
 * and in whether they send CORS headers at all. So this is a list, tried in order: a survey's own
 * service wherever one can be reached from a browser, and a shared republisher for the rest.
 *
 * What a source may be short of is the *surface* model. Terrain is what the hard constraints are
 * measured against and every source has it; canopy is what tells a walkable line from one through
 * the treetops. A source without it is not refused -- a measurement with the clearance exact and
 * the canopy unknown is worth far more than no measurement, provided the app says which it is. See
 * `hasSurface` on a loaded window.
 */

export interface WindowGrids {
  ground: Grid
  surface: Grid
}

export interface Source {
  id: string
  /** Named wherever a figure measured from it is shown, as the licence requires. */
  attribution: string
  /** Whether it offers the surface model as well as the terrain. */
  hasSurface: boolean
  /** Whether the terrain comes from the survey itself rather than from the republisher. */
  ownGround: boolean
  /** Whether it can be asked about this point at all, in EPSG:25833 metres. */
  covers(e: number, n: number): boolean
  /**
   * Fills what it has for one window. Throws {@link NoData} where it has nothing for this ground,
   * which is an answer rather than a failure: the next source is asked.
   */
  load(e0: number, n0: number, size: number, into: WindowGrids): Promise<void>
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

/** Thrown by a source that simply does not hold this ground, so the next one gets a turn. */
export class NoData extends Error {}

/* ------------------------------------------------------------------------------ survey services */

interface SurveySpec {
  id: string
  attribution: string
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
  /** Republished where the survey's own is out of a browser's reach: then hoehendaten.de has it. */
  ground: Layer | 'republished'
  surface: Layer
  cityModel?: CityModel
}

const survey = ({ states, ground, surface, ...rest }: SurveySpec): Source => ({
  ...rest,
  hasSurface: true,
  ownGround: ground !== 'republished',
  covers(e, n) {
    const { lat, lon } = toWgs84(e, n)
    return states.some((name) => nearState(name, lon, lat))
  },
  async load(e0, n0, size, into) {
    const held = await Promise.all([
      (ground === 'republished' ? sharedGround : ground).fill(e0, n0, size, into.ground),
      surface.fill(e0, n0, size, into.surface),
    ])
    if (!held.every(Boolean)) throw new NoData(`${rest.id} does not hold this window`)
  },
})

const BB_LOD1 = 'https://data.geobasis-bb.de/geobasis/daten/3d_gebaeude/lod1_gml'

/**
 * Brandenburg and Berlin: the ground the pipeline searched. The city model is Brandenburg's alone;
 * Berlin publishes its own, and asking this one about the city is a 404 per kilometre.
 */
export const brandenburg = survey({
  id: 'bb',
  attribution: 'GeoBasis-DE/LGB, dl-de/by-2.0',
  states: ['Brandenburg', 'Berlin'],
  ground: wcsLayer({ url: 'https://isk.geobasis-bb.de/ows/dgm_wcs', coverage: 'bb_dgm', zone: 33 }),
  surface: wcsLayer({ url: 'https://isk.geobasis-bb.de/ows/bdom_wcs', coverage: 'bb_bdom', zone: 33 }),
  cityModel: {
    states: ['Brandenburg'],
    tiles: (e0, n0, size) =>
      tilesForBounds(e0, n0, e0 + size, n0 + size).map((t) => `${BB_LOD1}/lod1_${t}.zip`),
  },
})

/**
 * Saxony-Anhalt, which publishes both models and publishes them in zone 32.
 *
 * Halle sits at 11.97 degrees east, a few kilometres the wrong side of the zone line, so this is
 * the case the reprojection above exists for. Its INSPIRE services are read through the proxy, since
 * they send their CORS header twice; the download portal has none at all.
 */
export const sachsenAnhalt = survey({
  id: 'st',
  attribution: 'GeoBasis-DE/LVermGeo ST, dl-de/by-2.0',
  states: ['Sachsen-Anhalt'],
  ground: wcsLayer({
    url: proxied('st', '/ows_INSPIRE_LVermGeo_ATKIS_EL_DGM_WCS'),
    coverage: 'INSPIRE_LVermGeo_EL_DGM1',
    zone: 32,
  }),
  surface: wcsLayer({
    url: proxied('st', '/ows_INSPIRE_LVermGeo_ATKIS_EL_DOM_WCS'),
    coverage: 'Coverage1',
    zone: 32,
  }),
})

/**
 * North Rhine-Westphalia, the fastest of them and the furthest from home.
 *
 * Aachen is nine degrees west of zone 33's central meridian, which is where `pointScale` earns its
 * keep -- see geo.ts. Everything else here is ordinary: a plain WCS in zone 32, a bare TIFF with no
 * MIME envelope, and both models answering a 256 m window in about half a second, against two to
 * three for Brandenburg.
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
  ground: wcsLayer({ url: 'https://www.wcs.nrw.de/geobasis/wcs_nw_dgm', coverage: 'nw_dgm', zone: 32 }),
  surface: wcsLayer({ url: 'https://www.wcs.nrw.de/geobasis/wcs_nw_dom', coverage: 'nw_dom', zone: 32 }),
})

/** Mecklenburg-Vorpommern, which publishes both models in zone 33 and needs no carrying across. */
export const mecklenburgVorpommern = survey({
  id: 'mv',
  attribution: 'GeoBasis-DE/M-V, dl-de/by-2.0',
  states: ['Mecklenburg-Vorpommern'],
  ground: wcsLayer({ url: 'https://www.geodaten-mv.de/dienste/dgm_wcs', coverage: 'mv_dgm', zone: 33 }),
  surface: wcsLayer({ url: 'https://www.geodaten-mv.de/dienste/dom_wcs', coverage: 'mv_dom1', zone: 33 }),
})

/* ------------------------------------------------------------------------------ Saxony */

const SN_SHARE = { dgm1: 'JCcXyifaNdLDnxZ', dom1: 'S6wwnFwX7882sZm', lod1: 'f6p5WLkLtJFef9b' } as const
const SN_TILE = 2000

const snLayer = (product: 'dgm1' | 'dom1'): Layer =>
  tileLayer({
    name: `sn-${product}`,
    zone: 33,
    side: SN_TILE,
    read: (e, n, into) =>
      unzipInto(
        proxied('sn', `/public.php/dav/files/${SN_SHARE[product]}/${product}_33${e / 1000}_${n / 1000}_2_sn_tiff.zip`),
        into,
      ),
  })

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
 * Saxony, which publishes both models as open data and will not let a browser read either.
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
  ground: snLayer('dgm1'),
  surface: snLayer('dom1'),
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

/* ------------------------------------------------------------------------------ the republisher */

const HD_API = 'https://api.hoehendaten.de:14444/v1/rawtif'

/**
 * How far this project's own coordinates reach, in degrees of longitude.
 *
 * The whole country now, where it used to stop at 9.5 E. Everything computed here is EPSG:25833
 * because Brandenburg is, and the old limit was the point past which a zone-33 easting was judged
 * to stop being honest -- which was the right worry and the wrong remedy. A grid metre is worth
 * 0.14 % less than a ground metre at 9.5 E and 0.46 % less at Aachen, so the error was already
 * there, unstated, at the very edge that was being defended. It is now taken out where it actually
 * matters, which is the length of a line and nowhere else. See `groundDistance` in geo.ts.
 *
 * What is left is a true limit rather than a chosen one: outside these the projection would be far
 * enough from its zone for the second-order terms this app ignores to start showing, and no German
 * survey is out there anyway.
 */
const USABLE_FROM = 5.5
const USABLE_TO = 19

const sharedLayer = (zone: 32 | 33): Layer =>
  tileLayer({
    name: 'hoehendaten',
    zone,
    side: 1000,
    async read(e, n, into) {
      const tif = await sharedTile(zone, e, n)
      if (!tif) return false
      await blitGeoTiff(tif, into)
      return true
    },
  })

const shared = { 32: sharedLayer(32), 33: sharedLayer(33) }

/**
 * The republished terrain, for the surveys whose own is out of a browser's reach as well.
 *
 * Tiles are kept in the zone their state publishes in, which is not always the one the ground lies
 * in: Bavaria is zone 32 throughout, two degrees into zone 33.
 */
const sharedGround: Layer = {
  async fill(e0, n0, size, into) {
    const zone = zoneOf(toWgs84(e0 + size / 2, n0 + size / 2).lon)
    const held = await shared[zone].fill(e0, n0, size, into)
    if (held && !into.data.some(Number.isNaN)) return true
    return (await shared[zone === 32 ? 33 : 32].fill(e0, n0, size, into)) || held
  },
}

/**
 * Höhendaten für Deutschland, which republishes the state surveys' own 1 m tiles.
 *
 * What comes back from here is the state's own GeoTIFF, unaltered, with that state's attribution
 * attached -- so a figure measured from it is as good as one measured from the source, and is
 * credited to it.
 *
 * Terrain only, whatever the state publishes: the surface model is not republished. So a line
 * planned where no survey's surface model can be read is measured against the ground exactly, and
 * against an estimate of what is standing on it.
 *
 * It is also a third party rather than a survey office, on a non-standard port and with a rate
 * limit of twelve hundred tiles an hour, which is the other reason it is asked last.
 */
export const hoehendaten: Source = {
  id: 'hoehendaten',
  attribution: 'the state survey offices, via hoehendaten.de',
  hasSurface: false,
  ownGround: false,
  covers(e, n) {
    const { lat, lon } = toWgs84(e, n)
    // Two limits, and they are different things. Germany is where the republisher can hold
    // anything at all, taken from the polygon the German extracts are cut with; the longitude range
    // is where this project's own projection is still honest. Outside either, asking would produce
    // an error a few seconds later rather than an answer.
    return lon >= USABLE_FROM && lon <= USABLE_TO && nearState('Germany', lon, lat)
  },
  async load(e0, n0, size, into) {
    if (!(await sharedGround.fill(e0, n0, size, into.ground))) throw new NoData('no tile covers this window')
  },
}

/**
 * One square kilometre of terrain, fetched once and kept for good.
 *
 * The service hands out its source tiles whole -- a thousand by a thousand metres, two to four
 * megabytes of them -- where every other fetch in this app is a 256 m window. So the tile is the
 * unit that is cached and sixteen windows are cut from each one, which is also what keeps the
 * request count inside a rate limit of twelve hundred tiles an hour.
 *
 * Kept in the same browser database as every other tile, which the state services' windows have
 * always used. This is the source that most deserves it: a window from a WCS is a quarter of a
 * megabyte and this is ten times that, it is a shared service with a rate limit rather than a
 * survey office, and a survey epoch does not change between page loads.
 */
const CACHE_PREFIX = 'hoehendaten:v1:'

async function sharedTile(zone: 32 | 33, e: number, n: number): Promise<ArrayBuffer | null> {
  const key = `${zone}_${e / 1000}_${n / 1000}`
  const kept = await readCached(CACHE_PREFIX + key)
  if (kept) return kept
  const res = await fetch(HD_API, {
    method: 'POST',
    // Both required: the service refuses a request that does not say it wants JSON back.
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({
      Type: 'RawTIFRequest',
      ID: key,
      Attributes: { Zone: zone, Easting: e + 500, Northing: n + 500 },
    }),
  })
  // A tile it does not hold is a 400 with an error in its own vocabulary; here it is a "no".
  if (!res.ok && res.status !== 400) throw new Error(`${res.status} from hoehendaten.de`)
  const body = (await res.json()) as HoehendatenReply
  if (body.Attributes?.Error?.Detail && !/not found/.test(body.Attributes.Error.Detail)) {
    throw new Error(`hoehendaten.de: ${body.Attributes.Error.Detail}`)
  }
  const first = body.Attributes?.RawTIFs?.[0]
  if (!first) return null
  const bytes = decodeBase64(first.Data)
  writeCached(CACHE_PREFIX + key, bytes)
  return bytes
}

interface HoehendatenReply {
  Attributes?: {
    RawTIFs?: { Data: string; Attribution?: string; Actuality?: string }[] | null
    Error?: { Detail?: string } | null
  }
}

function decodeBase64(text: string): ArrayBuffer {
  const raw = atob(text)
  const out = new Uint8Array(raw.length)
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i)
  return out.buffer
}

/* ------------------------------------------------------------------------------ surveys publishing files */

/**
 * Lower Saxony: square kilometres on object storage a browser may read, named with the year each was
 * flown. Its catalogue is asked for the name, and lists several where a tile was flown again.
 */
const niLayer = (product: 'dgm1' | 'dom1'): Layer =>
  tileLayer({
    name: `ni-${product}`,
    zone: 32,
    side: 1000,
    async read(e, n, into) {
      const { lat, lon } = utm32ToWgs84(e + 500, n + 500)
      const catalogue = `https://${product.slice(0, 3)}.stac.lgln.niedersachsen.de/collections/${product}/items`
      const res = await fetch(`${catalogue}?bbox=${lon},${lat},${lon + 1e-6},${lat + 1e-6}&limit=20`)
      if (!res.ok) throw new Error(`${res.status} for ${catalogue}`)
      const { features } = (await res.json()) as { features: { id: string; assets: Record<string, { href: string }> }[] }
      const newest = features
        .filter((f) => f.id.startsWith(`${product}_32_${e / 1000}_${n / 1000}_`))
        .sort((a, b) => b.id.localeCompare(a.id))[0]
      const tif = newest && (await fetchIfThere(newest.assets[`${product}-tif`]!.href))
      if (!tif) return false
      await blitGeoTiff(tif, into)
      return true
    },
  })

export const niedersachsen = survey({
  id: 'ni',
  attribution: 'GeoBasis-DE/LGLN, CC BY 4.0',
  states: ['Niedersachsen'],
  ground: niLayer('dgm1'),
  surface: niLayer('dom1'),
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
 * so files are read in parts, and the terrain comes from elsewhere although it is published here too.
 */
export const rheinlandPfalz = survey({
  id: 'rp',
  attribution: 'GeoBasis-DE/LVermGeoRP, dl-de/by-2.0',
  states: ['Rheinland-Pfalz'],
  ground: 'republished',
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
  ground: wcsLayer({ url: proxied('he', '/raster/dgm1/ows'), coverage: 'he_dgm1', zone: 32, axes: ['E', 'N'] }),
  surface: wcsLayer({ url: proxied('he', '/raster/dom1/ows'), coverage: 'dom1', zone: 32, axes: ['E', 'N'] }),
})

/**
 * Baden-Württemberg: 2 km tiles of four GeoTIFFs in a ZIP. Its terrain comes as 116 MB of text for
 * the same tile, so that is read from the republisher.
 */
export const badenWuerttemberg = survey({
  id: 'bw',
  attribution: 'LGL, www.lgl-bw.de, dl-de/by-2.0',
  states: ['Baden-Württemberg'],
  ground: 'republished',
  surface: tileLayer({
    name: 'bw-dom1',
    zone: 32,
    side: 2000,
    origin: [1000, 0],
    read: (e, n, into) => unzipInto(proxied('bw', `/data/dom1/dom1_32_${e / 1000}_${n / 1000}_2_bw.zip`), into),
  }),
})

/** Bavaria: 0.2 m tiles of 48 MB per square kilometre, which is why they are read in parts. */
export const bayern = survey({
  id: 'by',
  attribution: 'Bayerische Vermessungsverwaltung, CC BY 4.0',
  states: ['Bayern'],
  ground: 'republished',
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
    zone: 32,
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
  ground: 'republished',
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
  ground: 'republished',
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
  ground: 'republished',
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

/**
 * Survey services first, then the republisher.
 *
 * Being asked first is not a preference for the local office: a survey here is one that holds a
 * surface model, so wherever one answers a line knows what is standing under it. Around a border
 * several cover the same window, and each is asked for what the ones before it left empty. The
 * small states come before the ones around them, whose margin reaches across all of them.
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
  bayern,
  hoehendaten,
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
export function sourcesFor(e: number, n: number): Source[] {
  const able = SOURCES.filter((s) => s.covers(e, n))
  const known = answeredHere.get(areaKey(e, n))
  const first = able.find((s) => s.id === known)
  return first ? [first, ...able.filter((s) => s !== first)] : able
}

/** Remembers what worked, for the windows either side of this one. */
export const noteAnswered = (e: number, n: number, source: Source): void => {
  answeredHere.set(areaKey(e, n), source.id)
}

/** The first source that will answer for a point, or null where the planner has nothing to offer. */
export const sourceFor = (e: number, n: number): Source | null =>
  SOURCES.find((s) => s.covers(e, n)) ?? null
