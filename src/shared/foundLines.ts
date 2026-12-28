import type { AnchorOut, Candidate, HotspotArrays } from './types.js'

/**
 * What the map needs of a found line: where it is, and what the filters read. Everything else is
 * measured live once it is opened.
 */
export type FoundLine = Pick<
  Candidate,
  'id' | 'kind' | 'length' | 'exposure' | 'score' | 'canopyBlockedFraction' | 'offLevelRatio' | 'maxSagRatio'
> & Record<'a' | 'b', Pick<AnchorOut, 'lat' | 'lon' | 'aFrame'>>

/** The nationwide search's index.json under /lines/, naming the version everything else lies in. */
export interface LinesIndex {
  version: string
  /** Every 8 km square that was searched, with or without a line in it. */
  searched: string[]
  /** How many lines each square's file holds; a square with none has no file. */
  squares: Record<string, number>
  /** Where the sliders end, as in DatasetMeta. */
  ranges: { score: number; length: number; exposure: number }
}

/** hotspots.json beside the squares: each square's own, so a square can be left out. */
export type SquareHotspots = Record<string, HotspotArrays>

const round = (v: number, digits: number) => Math.round(v * 10 ** digits) / 10 ** digits

/** One line of a square's file. The names left out are three quarters of it. */
export const toRow = (l: FoundLine): number[] => [
  round(l.a.lat, 6), round(l.a.lon, 6), round(l.a.aFrame, 2),
  round(l.b.lat, 6), round(l.b.lon, 6), round(l.b.aFrame, 2),
  round(l.length, 1), round(l.exposure, 1), round(l.score, 1),
  round(l.canopyBlockedFraction, 3), round(l.offLevelRatio, 4), round(l.maxSagRatio, 4),
]

export function fromRow(row: number[]): FoundLine {
  const [aLat, aLon, aFrame, bLat, bLon, bFrame, length, exposure, score, blocked, offLevel, maxSag] = row as
    [number, number, number, number, number, number, number, number, number, number, number, number]
  return {
    id: `${aLat}_${aLon}__${bLat}_${bLon}`,
    kind: 'natural',
    a: { lat: aLat, lon: aLon, aFrame },
    b: { lat: bLat, lon: bLon, aFrame: bFrame },
    length,
    exposure,
    score,
    canopyBlockedFraction: blocked,
    offLevelRatio: offLevel,
    maxSagRatio: maxSag,
  }
}
