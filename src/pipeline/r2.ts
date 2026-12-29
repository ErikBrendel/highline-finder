import { createHash } from 'node:crypto'
import { AwsClient } from 'aws4fetch'
import { persistently } from './persistently.js'

/**
 * The R2 bucket the proxy serves, with the token GitHub Actions deploys with.
 *
 * Listed through Cloudflare's own API, which allows 1,200 calls in five minutes. Read and written
 * through R2's S3 one, which has no such limit. Never through the proxy: its 100,000 requests a day
 * are for the site.
 */

const ACCOUNT = '053ba900a5229724c70287fff3635098'
const NAME = 'highline-finder-osm'
const API = 'https://api.cloudflare.com/client/v4'
const BUCKET = `${API}/accounts/${ACCOUNT}/r2/buckets/${NAME}/objects`

const ATTEMPTS = 20
const PAUSE_MS = 20_000

async function ask(url: string): Promise<Response> {
  const headers = { Authorization: `Bearer ${process.env.CLOUDFLARE_API_TOKEN}` }
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(url, { headers }).catch((e: unknown) => {
      if (attempt === ATTEMPTS) throw e
      return null
    })
    if (res?.ok) return res
    const passing = !res || res.status === 429 || res.status >= 500
    if (!passing || attempt === ATTEMPTS) throw new Error(`${url}: HTTP ${res?.status} ${await res?.text()}`)
    await new Promise((resolve) => setTimeout(resolve, PAUSE_MS))
  }
}

/** The S3 keys that belong to the token: its id, and its hash. */
async function s3Client(token: string): Promise<AwsClient> {
  // The first knows a user's tokens, the second an account's.
  for (const owner of ['user', `accounts/${ACCOUNT}`]) {
    const res = await fetch(`${API}/${owner}/tokens/verify`, { headers: { Authorization: `Bearer ${token}` } })
    if (!res.ok) continue
    const { result } = (await res.json()) as { result: { id: string } }
    const secretAccessKey = createHash('sha256').update(token).digest('hex')
    return new AwsClient({ accessKeyId: result.id, secretAccessKey, service: 's3', region: 'auto' })
  }
  throw new Error('Cloudflare does not know CLOUDFLARE_API_TOKEN')
}

let client: Promise<AwsClient> | undefined

function clientOnce(): Promise<AwsClient> {
  const token = process.env.CLOUDFLARE_API_TOKEN
  if (!token) throw new Error('reading the bucket needs CLOUDFLARE_API_TOKEN')
  client ??= s3Client(token).catch((e: unknown) => {
    client = undefined
    throw e
  })
  return client
}

const objectAt = (key: string) => `https://${ACCOUNT}.r2.cloudflarestorage.com/${NAME}/${key}`

/** Null where there is no such object. */
export async function get(key: string): Promise<Buffer | null> {
  const s3 = await clientOnce()
  const res = await s3.fetch(objectAt(key))
  if (res.status === 404) return null
  if (!res.ok) throw new Error(`${key}: HTTP ${res.status}`)
  return Buffer.from(await res.arrayBuffer())
}

export async function put(key: string, body: string | Buffer<ArrayBuffer>, type: string, cacheControl: string): Promise<void> {
  await persistently(async () => {
    const s3 = await clientOnce()
    const headers = { 'Content-Type': type, 'Cache-Control': cacheControl }
    const res = await s3.fetch(objectAt(key), { method: 'PUT', headers, body })
    if (!res.ok) throw new Error(`${key}: HTTP ${res.status} ${await res.text()}`)
  })
}

export async function keysUnder(prefix: string): Promise<string[]> {
  const keys: string[] = []
  let cursor = ''
  do {
    const query = new URLSearchParams({ prefix, per_page: '1000', ...(cursor && { cursor }) })
    const page = (await (await ask(`${BUCKET}?${query}`)).json()) as {
      result: { key: string }[]
      result_info?: { cursor?: string; is_truncated?: boolean }
    }
    keys.push(...page.result.map((o) => o.key))
    cursor = page.result_info?.is_truncated ? (page.result_info.cursor ?? '') : ''
  } while (cursor)
  return keys
}
