/**
 * The R2 bucket the proxy serves, written through Cloudflare's own API with the token GitHub Actions
 * deploys with. Reading goes through the proxy instead, because this API allows 1,200 calls in five
 * minutes.
 */

const BUCKET =
  'https://api.cloudflare.com/client/v4/accounts/053ba900a5229724c70287fff3635098/r2/buckets/highline-finder-osm/objects'

const ATTEMPTS = 20
const PAUSE_MS = 20_000

async function ask(url: string, init: RequestInit = {}): Promise<Response> {
  const headers = { ...init.headers, Authorization: `Bearer ${process.env.CLOUDFLARE_API_TOKEN}` }
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(url, { ...init, headers }).catch((e: unknown) => {
      if (attempt === ATTEMPTS) throw e
      return null
    })
    if (res?.ok) return res
    const passing = !res || res.status === 429 || res.status >= 500
    if (!passing || attempt === ATTEMPTS) throw new Error(`${url}: HTTP ${res?.status} ${await res?.text()}`)
    await new Promise((resolve) => setTimeout(resolve, PAUSE_MS))
  }
}

export async function put(key: string, body: string | Buffer<ArrayBuffer>, type: string, cacheControl: string): Promise<void> {
  await ask(`${BUCKET}/${key}`, {
    method: 'PUT',
    headers: { 'Content-Type': type, 'Cache-Control': cacheControl },
    body,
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
