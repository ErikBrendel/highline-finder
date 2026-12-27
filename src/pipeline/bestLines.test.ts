import { describe, expect, it } from 'vitest'
import type { Candidate } from '../shared/types.js'
import { bestPerKm2 } from './bestLines.js'

const line = (id: string, e: number, score: number) =>
  ({ id, score, a: { e: e - 50, n: 500 }, b: { e: e + 50, n: 500 } }) as Candidate

describe('bestPerKm2', () => {
  it('keeps the best lines of each square kilometre, counted by their middle', () => {
    const kept = bestPerKm2([line('low', 200, 10), line('high', 300, 30), line('mid', 990, 20), line('next', 1010, 5)], 2)
    expect(kept.map((l) => l.id)).toEqual(['high', 'mid', 'next'])
  })
})
