import { describe, expect, it } from 'vitest'
import { toUtm33 } from '../shared/geo.js'
import { chunkAt, chunkName } from './chunks.js'
import { chunksOfState, inAnyState } from './stateGround.js'

describe('chunksOfState', () => {
  it('names the chunks that hold ground of a state, and no other', () => {
    const chunks = chunksOfState('Berlin')
    expect(chunks).toContain(chunkName(chunkAt(...toUtm33(52.52, 13.4))))
    expect(chunks).not.toContain(chunkName(chunkAt(...toUtm33(51.05, 13.74))))
  })

  it('knows other countries, which are not part of Germany', () => {
    const vaduz = toUtm33(47.14, 9.52)
    expect(chunksOfState('Liechtenstein')).toContain(chunkName(chunkAt(...vaduz)))
    expect(inAnyState(...vaduz)).toBe(false)
  })
})
