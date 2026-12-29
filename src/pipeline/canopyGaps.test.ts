import { afterEach, describe, expect, it, vi } from 'vitest'
import { Grid } from '../shared/grid.js'
import { readMap } from '../web/canopyMap.js'
import { readSurface } from '../web/sources.js'
import { fillCanopyGaps } from './canopyGaps.js'

vi.mock('../web/canopyMap.js', async (original) => ({ ...(await original<object>()), readMap: vi.fn() }))
vi.mock('../web/sources.js', () => ({ readSurface: vi.fn() }))

const TREES = 10
const MEADOW = 30

const flat = (height: number, size = 250) => {
  const grid = Grid.filled(size, size, 454000, 5850000 + size, 1)
  grid.data.fill(height)
  return grid
}

const landIs = (cover: number) => vi.mocked(readMap).mockResolvedValue(() => cover)
const surveyMeasures = (height: number) =>
  vi.mocked(readSurface).mockImplementation(async (into) => {
    into.data.fill(height)
    return []
  })

afterEach(() => vi.resetAllMocks())

describe('fillCanopyGaps', () => {
  it('takes the survey\'s heights where forest has no trees, and leaves the trees it has', async () => {
    landIs(TREES)
    surveyMeasures(64)
    const surface = flat(40, 500)
    surface.data[0] = 55
    expect(await fillCanopyGaps(flat(40, 500), surface)).toBe(true)
    expect([surface.at(0, 0), surface.at(1, 0), surface.at(499, 499)]).toEqual([55, 64, 64])
  })

  it('assumes a grown forest where no survey measures it', async () => {
    landIs(TREES)
    const surface = flat(40)
    await fillCanopyGaps(flat(40), surface)
    expect(surface.at(50, 50)).toBe(60)
  })

  it('leaves open land alone, and forest with any tree on it', async () => {
    surveyMeasures(64)
    landIs(MEADOW)
    const meadow = flat(40)
    expect(await fillCanopyGaps(flat(40), meadow)).toBe(false)
    expect(meadow.at(50, 50)).toBe(40)

    landIs(TREES)
    const felled = flat(40)
    felled.data[0] = 60
    expect(await fillCanopyGaps(flat(40), felled)).toBe(false)
    expect(felled.at(50, 50)).toBe(40)
  })
})
