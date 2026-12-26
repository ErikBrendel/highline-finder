import { afterEach, describe, expect, it, vi } from 'vitest'
import { zipSync } from 'fflate'
import { fromArchive } from './archive.js'

afterEach(() => vi.unstubAllGlobals())

describe('fromArchive', () => {
  it('reads one file by ranges, whatever folder and case it is stored under', async () => {
    const file = (n: number) => new Uint8Array(3000).map((_, i) => (i * n) % 251)
    const zip = zipSync({ 'a/One.TIF': file(3), 'b/two.tif': file(7) })
    vi.stubGlobal('fetch', async (_: string, init: { headers: { Range: string } }) => {
      const [, from, to] = /^bytes=(\d*)-(\d*)$/.exec(init.headers.Range)!
      const bytes = from ? zip.slice(Number(from), Number(to) + 1) : zip.slice(-Number(to))
      return new Response(bytes, { status: 206 })
    })
    expect(await fromArchive('https://x/a.zip', 'two.tif')).toEqual(file(7))
    expect(await fromArchive('https://x/a.zip', 'one.tif')).toEqual(file(3))
    expect(await fromArchive('https://x/a.zip', 'three.tif')).toBeNull()
  })
})
