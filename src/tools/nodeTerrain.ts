import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { init as initWebp } from '@jsquash/webp/decode.js'
import { useCacheStore } from '../web/tileCache.js'

const CACHE = new URL('../../data/cache/tiles/', import.meta.url).pathname

/**
 * The browser's tile cache, backed by a directory.
 *
 * Same keys, same bytes, same code path -- see `useCacheStore`. Without it a second run re-fetches
 * every elevation tile.
 */
const cacheFile = (key: string) => join(CACHE, `${createHash('sha1').update(key).digest('hex')}.bin`)

const diskCache = {
  async read(key: string): Promise<ArrayBuffer | null> {
    try {
      const b = await readFile(cacheFile(key))
      return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer
    } catch {
      return null
    }
  },
  async write(key: string, bytes: ArrayBuffer): Promise<void> {
    await writeFile(cacheFile(key), Buffer.from(bytes))
  },
}

/** The browser fetches the WebP decoder and has ImageData; Node needs both handed to it. */
async function prepareWebp(): Promise<void> {
  globalThis.ImageData ??= class {
    constructor(readonly data: Uint8ClampedArray, readonly width: number, readonly height: number) {}
  } as unknown as typeof ImageData
  const wasm = createRequire(import.meta.url).resolve('@jsquash/webp/codec/dec/webp_dec.wasm')
  // Its types only know the options object, but a compiled module is what it documents for Node.
  await initWebp(new WebAssembly.Module(readFileSync(wasm)) as never)
}

/** Lets the app's own terrain code (web/terrain.ts) run in Node. Call once, before any of it. */
export async function prepareTerrain(): Promise<void> {
  await prepareWebp()
  await mkdir(CACHE, { recursive: true })
  useCacheStore(diskCache)
}
