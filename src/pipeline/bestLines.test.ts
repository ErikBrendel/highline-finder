import { describe, expect, it } from 'vitest'
import type { Candidate } from '../shared/types.js'
import { bestPerKm2 } from './bestLines.js'

const line = (id: string, e: number, score: number) =>
  ({ id, score, a: { e: e - 50, n: 500 }, b: { e: e + 50, n: 500 } }) as Candidate

describe('bestPerKm2', () => {
  it('keeps the best lines of each square kilometre, counted by their middle', () => {
    const lines = [line('low', 200, 10), line('high', 400, 30), line('mid', 990, 20), line('next', 1200, 5)]
    expect(bestPerKm2(lines, 2, 100).map((l) => l.id)).toEqual(['high', 'mid', 'next'])
  })

  it('drops a line too near a better one, across the edge of a square too', () => {
    const lines = [line('better', 990, 20), line('twin', 1010, 10), line('other', 1100, 5)]
    expect(bestPerKm2(lines, 2, 100).map((l) => l.id)).toEqual(['better', 'other'])
  })
})
