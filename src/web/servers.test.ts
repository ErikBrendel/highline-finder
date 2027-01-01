import { afterEach, expect, it, vi } from 'vitest'
import { osmUrl } from './hosts.js'
import { isAbsent, persistently } from './layers.js'
import { ask, readable } from './servers.js'

afterEach(() => void vi.unstubAllGlobals())

const failure = async (url: string, reply: () => Promise<Response>) => {
  vi.stubGlobal('fetch', vi.fn(reply))
  return ask(url).then(() => null, (e: unknown) => e)
}
const refusing = (status: number) => () => Promise.resolve(new Response('', { status }))
const silent = () => Promise.reject(new TypeError('Failed to fetch'))

it('names the server and what it answered', async () => {
  expect(readable(await failure('https://proxy.example/sn/a.zip', refusing(503)))).toBe(
    'State survey of Saxony: the server answers with error 503.',
  )
  expect(readable(await failure('https://tiles.mapterhorn.com/1/2/3.webp', silent))).toBe(
    'Terrain server Mapterhorn: the server does not answer.',
  )
  expect(readable(await failure(osmUrl('index.json'), silent))).toContain('daily limit')
})

it('tries a dropped connection again, and takes a refusal for an answer', async () => {
  const job = vi.fn(() => failure('https://a.example/', silent).then((e) => { throw e }))
  await expect(persistently(job, [1])).rejects.toThrow('no answer')
  expect(job).toHaveBeenCalledTimes(2)
  const refused = await failure('https://a.example/', refusing(404))
  expect(isAbsent(refused)).toBe(true)
  const once = vi.fn(() => Promise.reject(refused))
  await expect(persistently(once, [1])).rejects.toThrow('404')
  expect(once).toHaveBeenCalledTimes(1)
})
