import { describe, expect, it } from 'vitest'
import { fromRow, toRow, type FoundLine } from './foundLines.js'

const line: FoundLine = {
  id: '50.912345_14.212345__50.913456_14.213456',
  a: { lat: 50.912345, lon: 14.212345, aFrame: 0.5 },
  b: { lat: 50.913456, lon: 14.213456, aFrame: 1.25 },
  length: 145.3,
  exposure: 38.2,
  score: 81.4,
  canopyBlockedFraction: 0.125,
  offLevelRatio: 0.0312,
  maxSagRatio: 0.0875,
  protected: true,
}

describe('a line in a square file', () => {
  it('comes back as it was written', () => {
    expect(fromRow(toRow(line))).toEqual(line)
  })
})
