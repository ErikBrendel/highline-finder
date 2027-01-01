import { afterEach, describe, expect, it, vi } from 'vitest'
import { receive } from './handover.js'
import { loadLibrary } from './spots.js'

const SPOTS = 'highline-finder.spots'
const library = (id: string, secret = false) =>
  JSON.stringify({
    spots: [{ id, name: id, edited: 1, secret, lines: secret ? [] : [{ id: 'l', name: '', a: { lat: 52, lon: 13 }, b: { lat: 52.001, lon: 13 } }] }],
    draft: null,
  })
const LOCKED = {
  [SPOTS]: library('quiet', true),
  'highline-finder.vault': JSON.stringify({ salt: 's', check: 'c' }),
  'highline-finder.sealed.quiet': 'ciphertext',
}

/** Opens the page with `kept` in its link and `held` already in storage. */
function arrive(kept: Record<string, string>, held: Record<string, string> = {}, referrer = 'https://erikbrendel.github.io/') {
  const store = new Map(Object.entries(held))
  const replaceState = vi.fn()
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
  })
  vi.stubGlobal('location', { pathname: '/', search: '?a=1', hash: `#spot=abc&kept=${encodeURIComponent(JSON.stringify(kept))}` })
  vi.stubGlobal('history', { replaceState })
  vi.stubGlobal('document', { referrer })
  return { file: receive(), store, url: replaceState.mock.calls[0]?.[2] }
}

afterEach(() => vi.unstubAllGlobals())

describe('receive', () => {
  it('fills an empty storage, locked spots included, and leaves only the rest of the link', () => {
    const { file, store, url } = arrive({ ...LOCKED, 'other-project.key': 'x' })
    expect(file).toBeNull()
    expect(Object.fromEntries(store)).toMatchObject(LOCKED)
    expect(store.has('other-project.key')).toBe(false)
    expect(url).toBe('/?a=1#spot=abc')
  })

  it('takes the same delivery once, so a line deleted since stays deleted', () => {
    const { store } = arrive({ [SPOTS]: library('old') })
    const emptied = { ...Object.fromEntries(store), [SPOTS]: '{"spots":[],"draft":null}' }
    expect(arrive({ [SPOTS]: library('old') }, emptied).file).toBeNull()
    expect(loadLibrary().spots).toEqual([])
  })

  it('touches nothing that is kept here already, and offers the delivery as a file', () => {
    const { file, store } = arrive(LOCKED, { [SPOTS]: library('mine') })
    expect(file).toEqual({ spots: [], sealed: { vault: { salt: 's', check: 'c' }, spots: [{ id: 'quiet', data: 'ciphertext' }] } })
    expect(store.get(SPOTS)).toBe(library('mine'))
    expect(store.size).toBe(1)
  })

  it('writes nothing unasked for a link from anywhere else', () => {
    const { file, store } = arrive({ [SPOTS]: library('old') }, {}, 'https://example.org/')
    expect(file?.spots.map((s) => s.id)).toEqual(['old'])
    expect(store.has(SPOTS)).toBe(false)
  })
})
