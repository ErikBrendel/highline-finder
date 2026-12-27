import { describe, expect, it } from 'vitest'
import { DEFAULT_CHUNKS } from './params.js'
import { chunksOfState } from './stateGround.js'

describe('chunksOfState', () => {
  it('names the chunks of Brandenburg that params.ts lists, but for one sliver at the border', () => {
    const chunks = new Set(chunksOfState('Brandenburg'))
    expect(DEFAULT_CHUNKS.filter((c) => !chunks.has(c))).toEqual(['40_739'])
    expect(chunks.size).toBe(DEFAULT_CHUNKS.length - 1)
  }, 30_000)
})
