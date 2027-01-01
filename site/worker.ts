import { CARD, cardView, drawCard } from '../src/shared/card.js'
import { toUtm33 } from '../src/shared/geo.js'
import { spanGeometry, type LatLon } from '../src/web/planPoints.js'
import { parseUrl } from '../src/web/urlState.js'

/**
 * What a messenger shows for a link to a line: its name, its length and a map with the line on it.
 *
 * Runs for the page itself and for the picture; every other file is served without it. A spot is
 * shared in the link's fragment, which never gets here, so it has the card of the page.
 */

interface Env {
  ASSETS: { fetch(request: Request | URL): Promise<Response> }
}

interface Meta {
  setAttribute(name: string, value: string): void
}
declare const HTMLRewriter: new () => {
  on(selector: string, handlers: { element(meta: Meta): void }): InstanceType<typeof HTMLRewriter>
  transform(page: Response): Response
}

const MAP = 'https://sgx.geodatenzentrum.de/wms_basemapde?SERVICE=WMS&REQUEST=GetMap&VERSION=1.3.0&STYLES=&CRS=EPSG:25833&LAYERS=de_basemapde_web_raster_farbe&FORMAT=image/png8'
const PATIENCE_MS = 5000

/** Anything longer is no highline, and its map would show half a state. */
const LONGEST_M = 5000

async function picture(a: LatLon, b: LatLon, metres: number): Promise<Response> {
  const [from, to] = [toUtm33(a.lat, a.lon), toUtm33(b.lat, b.lon)]
  const { bbox, pixelOf } = cardView(from, to)
  const url = `${MAP}&WIDTH=${CARD.width}&HEIGHT=${CARD.height}&BBOX=${bbox.map((v) => v.toFixed(1)).join(',')}`
  const map = await fetch(url, { signal: AbortSignal.timeout(PATIENCE_MS) })
  if (!map.ok) throw new Error(`basemap.de: HTTP ${map.status}`)
  const png = drawCard(new Uint8Array(await map.arrayBuffer()), pixelOf(from), pixelOf(to), metres)
  return new Response(new Uint8Array(png), {
    headers: { 'Content-Type': 'image/png', 'Cache-Control': 'private, max-age=86400' },
  })
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url)
    const { line: { a, b }, name } = parseUrl(url.search)
    const metres = a && b ? Math.round(spanGeometry(a, b).length) : 0
    const drawn = a && b && metres > 0 && metres <= LONGEST_M

    if (url.pathname === '/card.png') {
      const plain = () => env.ASSETS.fetch(new URL('/preview.png', url))
      return drawn ? picture(a, b, metres).catch(plain) : plain()
    }

    const page = await env.ASSETS.fetch(request)
    if (!drawn) return page
    const content = (value: string) => ({ element: (meta: Meta) => meta.setAttribute('content', value) })
    const ends = [a, b].map(({ lat, lon }) => `${lat},${lon}`)
    return new HTMLRewriter()
      .on('meta[property="og:title"]', content(`${name?.slice(0, 80) || 'Highline'}, ${metres} m`))
      .on('meta[property="og:description"]', content(
        `Mit Höhenprofil und 3D-Ansicht im Highline Finder. Karte: © GeoBasis-DE / BKG ${new Date().getFullYear()} CC BY 4.0, Line ergänzt`,
      ))
      .on('meta[property="og:image"]', content(`${url.origin}/card.png?a=${ends[0]}&b=${ends[1]}`))
      .transform(page)
  },
}
