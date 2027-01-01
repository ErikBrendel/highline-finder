import { upstream } from '../src/shared/proxied.js'

/**
 * The CORS header some open-data hosts will not send properly, added on the way through -- and the
 * OpenStreetMap blocks, served out of R2 under /osm/ with the same header, and what the nationwide
 * search found, under /lines/.
 *
 * GET and HEAD only, and only the paths src/shared/proxied.ts names. Range requests pass through,
 * because the canopy map and several surveys are files of up to a gigabyte read a few pieces at a time.
 * What is fetched whole is cached at the edge as well: a survey epoch does not change for months, and
 * a second planner in the same valley should not cost GeoSN another 30 MB.
 */

/** Just the part of Cloudflare's R2 binding this uses. */
interface Bucket {
  get(key: string): Promise<{ body: ReadableStream; httpEtag: string; writeHttpMetadata(h: Headers): void } | null>
}

interface Env {
  /** The OpenStreetMap blocks from `npm run osm:upload`, and the lines from `npm run nationwide:publish`. */
  OSM: Bucket
}

const ALLOWED = /^(https:\/\/highline-finder\.org|https:\/\/erikbrendel\.github\.io|http:\/\/localhost(:\d+)?)$/
const MONTH = 30 * 24 * 3600
const PATIENCE_MS = 3000
const HURRIED_ATTEMPTS = 3

/**
 * A fetch that gives up on a silent host a few times before waiting it out.
 *
 * Saxony-Anhalt's server never answers about a third of the windows asked for through Cloudflare, and
 * it is the same windows every time, while asked directly it serves them all. Cloudflare seems to
 * choose the machine a request leaves from by its URL, and that server to ignore some of them. So a
 * retry has to be a different URL, which a parameter nobody reads makes it. The last attempt has no
 * limit, so a host that is merely slow still gets to answer.
 *
 * A whole file in reply to a range is asked for again too: right after a deployment Hamburg's and
 * Bremen's archives came back that way, a gigabyte each.
 */
async function persistentFetch(url: string, init: RequestInit): Promise<Response> {
  const ranged = new Headers(init.headers).has('Range')
  const variant = (attempt: number) => (attempt ? `${url}${url.includes('?') ? '&' : '?'}attempt=${attempt}` : url)
  for (let attempt = 0; attempt < HURRIED_ATTEMPTS; attempt++) {
    const patience = new AbortController()
    const timer = setTimeout(() => patience.abort(), PATIENCE_MS)
    try {
      const reply = await fetch(variant(attempt), { ...init, signal: patience.signal })
      if (!ranged || reply.status !== 200) return reply
      await reply.body?.cancel()
    } catch (e) {
      if (!patience.signal.aborted) throw e
    } finally {
      clearTimeout(timer)
    }
  }
  return fetch(variant(HURRIED_ATTEMPTS), init)
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const origin = request.headers.get('Origin') ?? ''
    const cors: Record<string, string> = ALLOWED.test(origin)
      ? {
          'Access-Control-Allow-Origin': origin,
          'Access-Control-Allow-Headers': 'Range',
          // A browser asks before sending several ranges at once, and that counts as a request too.
          'Access-Control-Max-Age': '86400',
          'Access-Control-Expose-Headers': 'Content-Range, Content-Length, Accept-Ranges, ETag',
          Vary: 'Origin',
        }
      : {}
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors })
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return new Response('method not allowed', { status: 405, headers: cors })
    }
    const { pathname: path, search } = new URL(request.url)
    // The raw results hold the places that are left out when publishing.
    if (path.startsWith('/lines/found/')) return new Response('not public', { status: 404, headers: cors })
    if (path.startsWith('/osm/') || path.startsWith('/lines/')) {
      const object = await env.OSM.get(path.slice(1))
      if (!object) return new Response('no such block', { status: 404, headers: cors })
      const headers = new Headers(cors)
      object.writeHttpMetadata(headers)
      headers.set('ETag', object.httpEtag)
      return new Response(request.method === 'HEAD' ? null : object.body, { headers })
    }
    const target = upstream(path + search)
    if (!target) return new Response('not proxied', { status: 404, headers: cors })

    const range = request.headers.get('Range')
    const reply = await persistentFetch(target, {
      method: request.method,
      headers: range ? { Range: range } : {},
      ...(range
        ? { cache: 'no-store' }
        : { cf: { cacheEverything: true, cacheTtlByStatus: { '200-299': MONTH, '300-599': 0 } } }),
    } as RequestInit)
    const headers = new Headers(cors)
    for (const name of ['Content-Type', 'Content-Length', 'Content-Range', 'Accept-Ranges', 'ETag', 'Last-Modified']) {
      const value = reply.headers.get(name)
      if (value) headers.set(name, value)
    }
    if (reply.ok) headers.set('Cache-Control', `public, max-age=${MONTH}`)
    return new Response(reply.body, { status: reply.status, headers })
  },
}
