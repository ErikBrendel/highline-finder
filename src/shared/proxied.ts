/**
 * The files this app reads through its own proxy, because their hosts send no usable CORS header.
 *
 * GeoSN said so in writing: the GeoCloud cannot carry the header and they suggested a proxy of our
 * own. The canopy height map sits in an S3 bucket whose CORS configuration is not ours to change.
 * Saxony-Anhalt's coverages send the header twice, `*` and the origin, which every browser refuses.
 * Hesse's answer 403 to any request that names an origin. Hamburg's archive allows every origin but
 * not the Range header, without which it is a gigabyte. The rest simply send no header.
 * All are open data, so the proxy adds nothing but the header -- and it forwards only paths, query
 * included, that match these patterns, so it cannot be used to fetch anything else.
 *
 * Shared by the Cloudflare worker that does this in production (proxy/worker.ts) and by the dev
 * server, which does the same from Node. See web/hosts.ts for how a URL is routed to either.
 */
export const PROXIED = {
  sn: {
    origin: 'https://geocloud.landesvermessung.sachsen.de',
    path: /^\/public\.php\/dav\/files\/(?:(?:JCcXyifaNdLDnxZ\/dgm1|S6wwnFwX7882sZm\/dom1)_33\d{3}_\d{4}_2_sn_tiff|f6p5WLkLtJFef9b\/lod1_33\d{3}_\d{4}_2_sn_citygml)\.zip$/,
  },
  st: {
    origin: 'https://geodatenportal.sachsen-anhalt.de',
    path: /^\/ows_INSPIRE_LVermGeo_ATKIS_EL_(?:DGM_WCS\?SERVICE=WCS&VERSION=2\.0\.1&REQUEST=GetCoverage&COVERAGEID=INSPIRE_LVermGeo_EL_DGM1|DOM_WCS\?SERVICE=WCS&VERSION=2\.0\.1&REQUEST=GetCoverage&COVERAGEID=Coverage1)&FORMAT=image\/tiff&SUBSET=x\(\d{6},\d{6}\)&SUBSET=y\(\d{7},\d{7}\)$/,
  },
  he: {
    origin: 'https://inspire-hessen.de',
    path: /^\/raster\/(?:dgm1\/ows\?SERVICE=WCS&VERSION=2\.0\.1&REQUEST=GetCoverage&COVERAGEID=he_dgm1|dom1\/ows\?SERVICE=WCS&VERSION=2\.0\.1&REQUEST=GetCoverage&COVERAGEID=dom1)&FORMAT=image\/tiff&SUBSET=E\(\d{6},\d{6}\)&SUBSET=N\(\d{7},\d{7}\)$/,
  },
  bw: {
    origin: 'https://opengeodata.lgl-bw.de',
    path: /^\/data\/dom1\/dom1_32_\d{3}_\d{4}_2_bw\.zip$/,
  },
  by: {
    origin: 'https://download1.bayernwolke.de',
    path: /^\/a\/dom20\/DOM\/32\d{3}_\d{4}_20_DOM\.tif$/,
  },
  hh: {
    origin: 'https://www.daten-hamburg.de',
    path: /^\/opendata\/Digitales_Hoehenmodell_bDOM\/dom1_hh_2022-11-21\.zip$/,
  },
  sl: {
    origin: 'https://www.shop.lvgl.saarland.de',
    path: /^\/cloud\/public\.php\/dav\/files\/NK8ndP55qAqGEZD\/OD_DOM1_2025_tif_LK\/DOM1_tif_(?:MZG|NK|SB|SLS|SPK|WND)_EPSG-25832_Entstehung-2025\.zip$/,
  },
  hb: {
    origin: 'https://gdi2.geo.bremen.de',
    path: /^\/inspire\/download\/DOM\/data\/Gitternetz_DOM1_(?:2017_HB|2015_BHV)_ASCII_XYZ\.zip$/,
  },
  chm: {
    origin: 'https://dataforgood-fb-data.s3.amazonaws.com',
    path: /^\/forests\/v2\/global\/dinov3_global_chm_v2_ml3\/chm\/[0-3]{10}\.tif$/,
  },
} as const

export type ProxiedHost = keyof typeof PROXIED

/** The upstream URL for a proxy path and query such as `/sn/public.php/...`, or null for anything else. */
export function upstream(path: string): string | null {
  const m = /^\/([a-z]+)(\/.*)$/.exec(path)
  if (!m || !Object.hasOwn(PROXIED, m[1]!)) return null
  const host = PROXIED[m[1] as ProxiedHost]
  return host.path.test(m[2]!) ? host.origin + m[2] : null
}
