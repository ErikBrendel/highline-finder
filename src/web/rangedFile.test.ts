import { afterEach, expect, it, vi } from 'vitest'
import { RangedFile } from './rangedFile.js'

const FILE = Uint8Array.from({ length: 300_000 }, (_, i) => i % 251)

afterEach(() => void vi.unstubAllGlobals())

/** Answers ranges as a web server does: one as it is, several in parts. */
function serve() {
  const fetched = vi.fn(async (_url: string, init: RequestInit) => {
    const ranges = (init.headers as Record<string, string>).Range!.slice('bytes='.length).split(',')
      .map((r) => r.split('-').map(Number) as [number, number])
    const cut = ([from, to]: [number, number]) => FILE.slice(from, to + 1)
    if (ranges.length === 1) return new Response(cut(ranges[0]!), { status: 206, headers: { 'Content-Type': 'image/tiff' } })
    const body = ranges.flatMap((r) => [`\r\n--x\r\nContent-Type: image/tiff\r\nContent-Range: bytes ${r[0]}-${r[1]}/300000\r\n\r\n`, cut(r)])
    return new Response(new Blob([...body, '\r\n--x--\r\n']), { status: 206, headers: { 'Content-Type': 'multipart/byteranges; boundary=x' } })
  })
  vi.stubGlobal('fetch', fetched)
  return fetched
}
const bytes = (from: number, length: number) => FILE.slice(from, from + length).buffer

it('reads the index once and everything else wanted together in one request', async () => {
  const fetched = serve()
  const file = new RangedFile('https://a.example/a.tif')
  expect(await file.fetch([{ offset: 0, length: 8 }])).toEqual([bytes(0, 8)])
  expect(await file.fetch([{ offset: 100, length: 4 }])).toEqual([bytes(100, 4)])
  expect(fetched).toHaveBeenCalledTimes(1)

  const [far, near] = await Promise.all([
    file.fetch([{ offset: 250_000, length: 500 }]),
    file.fetch([{ offset: 100_000, length: 900 }, { offset: 101_000, length: 10 }]),
  ])
  expect(far).toEqual([bytes(250_000, 500)])
  expect(near).toEqual([bytes(100_000, 900), bytes(101_000, 10)])
  expect(fetched).toHaveBeenCalledTimes(2)
  expect(fetched.mock.calls[1]![1].headers).toEqual({ Range: 'bytes=100000-101009,250000-250499' })
})

it('asks for one range at a time where a server will not join them', async () => {
  const joining = serve()
  const fetched = vi.fn(async (url: string, init: RequestInit) =>
    String((init.headers as Record<string, string>).Range).includes(',') ? new Response('all of it') : joining(url, init),
  )
  vi.stubGlobal('fetch', fetched)
  const pieces = [{ offset: 100_000, length: 900 }, { offset: 250_000, length: 500 }]
  const file = new RangedFile('https://a.example/a.tif')
  for (const calls of [3, 5]) {
    expect(await file.fetch(pieces)).toEqual([bytes(100_000, 900), bytes(250_000, 500)])
    expect(fetched).toHaveBeenCalledTimes(calls)
  }
})

it('names a server that sends the whole file instead', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => new Response('all of it', { status: 200 })))
  await expect(new RangedFile('https://a.example/a.tif').fetch([{ offset: 0, length: 8 }])).rejects.toThrow('200 for https://a.example')
})
