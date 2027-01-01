import { PROXIED, type ProxiedHost } from '../shared/proxied.js'

/**
 * The surveys that will not answer a development machine.
 *
 * Saxony-Anhalt's and Schleswig-Holstein's services echo any `https://` origin and send no CORS
 * header at all to an `http://` one, so every request to them succeeds from the deployed site and
 * is blocked by the browser on `http://localhost` -- as a bare `TypeError: NetworkError`, which
 * says nothing about why. Every other service this app talks to answers a plain localhost origin
 * happily.
 *
 * In development those requests go to the dev server instead, which fetches them from Node where
 * there is no such thing as CORS and hands them back same-origin. See `server.proxy` in
 * vite.config.ts. In a build the URL is untouched, because the deployed origin is https and the
 * services are content with that.
 */
export const HTTPS_ONLY = {
  st: 'https://geodatenportal.sachsen-anhalt.de',
  sh: 'https://dienste.gdi-sh.de',
}

/**
 * Optional, because Node has no `import.meta.env` at all and the tools import this transitively:
 * `npm run slackmap` measures lines through the same source registry the browser uses, and there
 * neither the dev server nor CORS exists, so the untouched URL is the right one.
 */
export function reachable(url: string): string {
  if (!import.meta.env?.DEV) return url
  const [host, origin] = Object.entries(HTTPS_ONLY).find(([, origin]) => url.startsWith(origin)) ?? []
  return host ? `/via/${host}${url.slice(origin!.length)}` : url
}

/**
 * The hosts that send no CORS header, or a broken one, through the Cloudflare worker in proxy/.
 *
 * In development the dev server stands in for it on the same paths (see vite.config.ts), so a
 * change to the routes can be tried before the worker is redeployed. In Node there is no CORS to
 * get around, so the pipeline and the tools ask the host itself.
 */
export const PROXY = 'https://highline-finder-proxy.erik-brendel.workers.dev'

/** The OpenStreetMap blocks, which the same worker serves out of R2 -- in development too. */
export const osmUrl = (path: string): string => `${PROXY}/osm/${path}`

/** What the nationwide search found, from the same place. */
export const linesUrl = (path: string): string => `${PROXY}/lines/${path}`

export function proxied(host: ProxiedHost, path: string): string {
  if (!import.meta.env) return PROXIED[host].origin + path
  return import.meta.env.DEV ? `/via/${host}${path}` : `${PROXY}/${host}${path}`
}
