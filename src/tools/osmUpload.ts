import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'

/**
 * Publishes what `npm run osm` and `npm run osm:buildings` built to the R2 bucket the proxy Worker
 * serves as /osm/ and /osm/buildings/. A product that is not built on this machine is left alone.
 *
 * Blocks first, under their build's version, then the index naming that version. Until the index is
 * replaced every browser reads the previous build whole, and after it the new one whole; a block is
 * never overwritten, so the year-long cache on it is safe.
 *
 * `--prune` then deletes every version but the newest two. The index is cached for five minutes, so
 * the one before is still being read by tabs opened just before the swap; prune on the next update.
 *
 * Talks to R2 through its S3 API with the aws CLI.
 */

const BUCKET = 'highline-finder-osm'
/** The local aws profile holding an R2 API token's key pair, scoped to this bucket. */
const PROFILE = 'cloudflare-private-r2'
const ACCOUNT = '053ba900a5229724c70287fff3635098'
const PRODUCTS = [
  { built: new URL('../../data/osm/', import.meta.url).pathname, target: `s3://${BUCKET}/osm` },
  { built: new URL('../../data/osm-buildings/', import.meta.url).pathname, target: `s3://${BUCKET}/osm/buildings` },
]

const aws = (...args: string[]) =>
  execFileSync('aws', [...args, '--profile', PROFILE, '--endpoint-url', `https://${ACCOUNT}.r2.cloudflarestorage.com`], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'inherit'],
  })

async function publish(built: string, target: string): Promise<void> {
  const index = JSON.parse(await readFile(join(built, 'index.json'), 'utf8')) as { version: string; blocks: string[] }
  const files = new Set(await readdir(join(built, index.version)))
  const missing = index.blocks.filter((key) => !files.has(`${key}.bin`))
  if (missing.length || files.size !== index.blocks.length) {
    throw new Error(`${built} does not match its index (${missing.length} missing, ${files.size} files): rebuild it`)
  }

  console.log(`uploading ${files.size} blocks of ${index.version} to ${target}`)
  aws('s3', 'sync', join(built, index.version), `${target}/${index.version}/`, '--only-show-errors',
    '--content-type', 'application/octet-stream', '--cache-control', 'public, max-age=31536000, immutable')
  aws('s3', 'cp', join(built, 'index.json'), `${target}/index.json`, '--only-show-errors',
    '--content-type', 'application/json', '--cache-control', 'public, max-age=300')
  console.log(`index now names ${index.version}`)

  if (!process.argv.includes('--prune')) return
  const versions = aws('s3', 'ls', `${target}/`)
    .split('\n')
    // Versions start with their date; the buildings lie in a folder beside the other versions.
    .map((l) => /PRE (\d{8}-\S+)\/$/.exec(l.trim())?.[1])
    .filter((v): v is string => !!v)
    .sort()
  for (const old of versions.slice(0, -2)) {
    console.log(`pruning ${old}`)
    aws('s3', 'rm', `${target}/${old}/`, '--recursive', '--only-show-errors')
  }
}

async function main(): Promise<void> {
  const ready = PRODUCTS.filter(({ built }) => existsSync(join(built, 'index.json')))
  if (!ready.length) throw new Error('nothing built: run `npm run osm` or `npm run osm:buildings` first')
  for (const { built, target } of ready) await publish(built, target)
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
