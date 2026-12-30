import { describe, expect, it } from 'vitest'
import { crossAtAnchor } from './crossing.js'

describe('lines crossing beside a shared anchor', () => {
  const east = { a: [0, 0], b: [100, 0] } satisfies Parameters<typeof crossAtAnchor>[0]

  it('flags two swapped ends, whichever way round the lines are drawn', () => {
    expect(crossAtAnchor(east, { a: [0, -1], b: [80, 60] })).toBe(true)
    expect(crossAtAnchor(east, { a: [80, 60], b: [0, -1] })).toBe(true)
  })

  it('leaves alone lines in order, from one point, or crossing far out', () => {
    expect(crossAtAnchor(east, { a: [0, 1], b: [80, 60] })).toBe(false)
    expect(crossAtAnchor(east, { a: [0, 0], b: [80, 60] })).toBe(false)
    expect(crossAtAnchor(east, { a: [0, -4], b: [100, 4] })).toBe(false)
  })
})
