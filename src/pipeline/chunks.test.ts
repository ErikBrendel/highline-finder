import { describe, expect, it } from 'vitest'
import {
  chunkAt,
  chunkBounds,
  chunkName,
  chunksOver,
  loadedBounds,
  owns,
  parseChunk,
} from './chunks.js'
import { DEFAULT_PARAMS } from './params.js'

const p = DEFAULT_PARAMS

describe('the chunk lattice', () => {
  it('tiles the plane exactly once', () => {
    // Every point belongs to the chunk that owns it, and to no other. Half-open bounds are what
    // make that true on the seams, which is where a duplicate line would otherwise appear.
    for (const [e, n] of [[0, 0], [424000, 5832000], [423999.9, 5839999.9], [-1, -1]] as const) {
      const here = chunkAt(e, n)
      expect(owns(chunkBounds(here), e, n)).toBe(true)
      for (const [de, dn] of [[-1, 0], [1, 0], [0, -1], [0, 1]] as const) {
        expect(owns(chunkBounds({ e: here.e + de, n: here.n + dn }), e, n)).toBe(false)
      }
    }
  })

  it('does not move when the search area does', () => {
    // The whole point of a fixed grid: a chunk is where it is, not where the run started.
    expect(chunkBounds(parseChunk('53_729'))).toEqual({
      minE: 424000, minN: 5832000, maxE: 432000, maxN: 5840000,
    })
  })

  it('rejects a name it cannot read rather than searching nowhere', () => {
    expect(() => parseChunk('53-729')).toThrow(/not a chunk name/)
    expect(() => parseChunk('')).toThrow()
  })

  it('round-trips a name', () => {
    expect(chunkName(chunkAt(424001, 5832001))).toBe('53_729')
  })
})

describe('chunksOver', () => {
  it('covers a box with the chunks that own its ground', () => {
    const box = { minE: 423000, minN: 5831000, maxE: 425000, maxN: 5833000 }
    expect(chunksOver(box).map(chunkName).sort())
      .toEqual(['52_728', '52_729', '53_728', '53_729'])
  })
})

describe('loadedBounds', () => {
  it('reaches further than the chunk owns, by more than a partner can be away', () => {
    const [loaded, owned] = [loadedBounds(parseChunk('53_729')), chunkBounds(parseChunk('53_729'))]
    expect(owned.minE - loaded.minE).toBeGreaterThanOrEqual(p.maxLength)
    expect(loaded.maxE - owned.maxE).toBeGreaterThanOrEqual(p.maxLength)
    expect(loaded.maxN - owned.maxN).toBeGreaterThanOrEqual(p.maxLength)
    // South is only probed, not paired across, but the probes still need ground under them.
    expect(owned.minN - loaded.minN).toBeGreaterThanOrEqual(p.nearProbeLength + p.dropSearchRadius)
  })
})
