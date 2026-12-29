import { describe, expect, it } from 'vitest'
import { BLOCK, splitFeatures, type OsmFeature } from '../shared/osmBlocks.js'
import { WaterMask } from '../shared/water.js'
import { addSea, joinCoast } from './sea.js'

const roads = (e: number, n: number): OsmFeature[] =>
  Array.from({ length: 30 }, (_, id) => ({
    id, kind: 'street', name: 'residential', half: 2, bridge: false, pts: [e, n, e + 50, n],
  }))

/** Four blocks by three with land in the south, and the sea in them as a mask of 100 m cells. */
function seaFrom(coast: number[][]) {
  const blocks = new Map<string, OsmFeature[]>([['1-0', roads(12_000, 1_000)], ['2-0', roads(20_000, 1_000)]])
  let id = 0
  addSea(blocks, coast, () => --id)
  const mask = new WaterMask({ w: 320, h: 240, e0: 0, n1: 3 * BLOCK, res: 100 })
  for (const features of blocks.values()) mask.add(splitFeatures(features, new Set()).water)
  return mask
}

function countIn(sea: WaterMask, minE: number, minN: number, maxE: number, maxN: number): number {
  let count = 0
  for (let e = minE + 50; e < maxE; e += 100) for (let n = minN + 50; n < maxN; n += 100) if (sea.covers(e, n)) count++
  return count
}

describe('the sea', () => {
  // Land is on the left, so the mainland's coast runs west and an island's counterclockwise.
  const mainland = [[31_900, 10_050, 20_000, 9_050], [20_000, 9_050, 12_000, 11_050, 100, 10_050]]
  const island = [15_000, 12_000, 17_000, 12_000, 17_000, 14_000, 15_000, 14_000, 15_000, 12_000]
  const islet = [18_000, 13_000, 19_000, 13_000, 19_000, 14_000, 18_000, 14_000, 18_000, 13_000]
  const sea = seaFrom([...mainland, island, islet])

  it('lies to the right of the coast, and in the blocks beyond it', () => {
    expect(sea.covers(12_000, 11_500)).toBe(true)
    expect(sea.covers(12_000, 10_500)).toBe(false)
    expect(sea.covers(20_000, 9_500)).toBe(true)
    expect(sea.covers(12_000, 15_900)).toBe(true)
  })

  it('leaves out islands, and nothing between them', () => {
    expect(sea.covers(15_500, 13_000)).toBe(false)
    expect(sea.covers(16_500, 13_000)).toBe(false)
    expect(sea.covers(14_500, 13_000)).toBe(true)
    expect(sea.covers(17_500, 13_000)).toBe(true)
    expect(countIn(sea, 15_000, 12_000, 19_100, 14_100)).toBe(41 * 21 - 20 * 20 - 10 * 10)
  })

  it('does not reach the blocks on the land side', () => {
    expect(sea.covers(12_000, 7_000)).toBe(false)
    expect(sea.covers(20_000, 4_000)).toBe(false)
  })

  it('bridges the gap a border leaves in the coast', () => {
    expect(joinCoast([[30_000, 0, 5_000, 0], [4_000, 0, 0, 0], [90_000, 0, 80_000, 0]])).toEqual(
      expect.arrayContaining([[30_000, 0, 5_000, 0, 4_000, 0, 0, 0], [90_000, 0, 80_000, 0]]),
    )
  })
})
