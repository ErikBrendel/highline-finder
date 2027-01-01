import { useEffect, useMemo } from 'react'
import type { Pos } from '../shared/grid.js'
import type { Candidate, Params } from '../shared/types.js'
import { measuredHalfWidth } from '../shared/profile.js'
import { DEFAULT_PARAMS as params } from '../pipeline/params.js'
import { coverAlong, ensureCover } from './landcover.js'
import type { WingSample } from './ProfileChart.js'
import { report } from './report.js'
import {
  assumedRoofAlong, canopyAlong, earthMovedAlong, groundSampler, onBuilding, rereadSurface, surfaceRefusal,
  surfaceSampler, type Canopy,
} from './terrain.js'

/** How far past each anchor the profile shows terrain, and at how many samples. */
const WING_FRACTION = 0.02
const WING_POINTS = 20

/**
 * What is known about what stands along the corridor a line of this span is measured over.
 *
 * One expression, used both to tell the reader and to tell `planLine`, so the banner and the
 * figures cannot end up disagreeing about whether anything was known about what is standing here.
 * The corridor is the one the measurement actually reads -- see `measuredHalfWidth` -- rather than
 * the wider one the drag prefetches.
 */
export const canopyOver = (a: Pos, b: Pos, length: number, p: Params): Canopy =>
  canopyAlong(a, b, measuredHalfWidth(length, p))

/**
 * What stands and lies along the shown line, read again whenever more of the ground or its cover lands.
 *
 * `samples` is how many points the profile has, 0 while there is none.
 */
export function useSurroundings(
  c: Candidate | null,
  samples: number,
  version: { terrain: number; cover: number; attempt: number },
) {
  /**
   * Ground a little way past each anchor, for the chart to draw behind the span.
   *
   * A profile that stops dead at the anchor says nothing about what that anchor is standing on the
   * edge of, and whether the ground falls away past it or carries on flat is most of what tells a
   * cliff top from a field. Read from the same samplers everything else uses, so it costs no fetch:
   * the band already loaded for measuring the line reaches this far past its ends.
   *
   * Samples over ground nobody has covered are dropped rather than guessed, so a wing simply stops
   * where the survey does.
   */
  const wings = useMemo(() => {
    if (!c || !(c.length > 0)) return null
    const margin = c.length * WING_FRACTION
    const [de, dn] = [(c.b.e - c.a.e) / c.length, (c.b.n - c.a.n) / c.length]
    const at = (d: number) => ({ e: c.a.e + de * d, n: c.a.n + dn * d })
    const arm = (from: number, to: number) => {
      // Buildings and water from the same reader the measured stretch uses, over the wing's own two
      // ends, so the two halves of the chart cannot disagree about what is a building.
      const cover = coverAlong(at(from), at(to), WING_POINTS + 1)
      const out: WingSample[] = []
      for (let i = 0; i <= WING_POINTS; i++) {
        const d = from + ((to - from) * i) / WING_POINTS
        const { e, n } = at(d)
        const ground = groundSampler.sample(e, n)
        if (Number.isNaN(ground)) continue
        const surface = surfaceSampler.sample(e, n)
        out.push({
          d,
          ground,
          surface: Number.isNaN(surface) ? ground : surface,
          kind: cover.kind[i]!,
          bare: cover.bare[i]!,
        })
      }
      return out
    }
    const before = arm(-margin, 0)
    const after = arm(c.length, c.length + margin)
    // No margin at all rather than an empty strip: the chart's width is worth more than a gesture
    // toward ground that was never measured.
    if (before.length < 2 && after.length < 2) return null
    return { before, after, margin }
  }, [c, version.terrain, version.cover])

  const ends = useMemo(
    () => c && { a: { e: c.a.e, n: c.a.n }, b: { e: c.b.e, n: c.b.n } },
    [c],
  )

  /**
   * Whether the canopy figures for this line were measured, estimated, or describe bare earth.
   *
   * Where no survey's surface model can be read the canopy map's estimate stands in, and where that
   * fails too the surface is the terrain, so every figure stays finite. Either is fine as long as it
   * is said out loud.
   */
  const canopy = useMemo(
    (): Canopy => (ends ? canopyOver(ends.a, ends.b, c!.length, params) : 'measured'),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [ends, version.terrain],
  )
  const surfaceFailure = useMemo(
    () => ends && surfaceRefusal(ends.a, ends.b, measuredHalfWidth(c!.length, params)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [ends, version.terrain],
  )
  const assumedRoof = useMemo(
    () => !!ends && assumedRoofAlong(ends.a, ends.b),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [ends, version.terrain],
  )
  const earthMoved = useMemo(
    () => !!ends && earthMovedAlong(ends.a, ends.b),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [ends, version.terrain],
  )

  /**
   * Land cover along whatever line is on screen: water for the chart to draw, and roads for the
   * planner to hold the line to.
   *
   * Debounced, because dragging an anchor moves the line many times a second and each new block is a
   * request. Buildings need no equivalent -- they arrive with the elevation, since they
   * are part of the measurement rather than an annotation on it.
   *
   * One fetch serves both, because the shown line is always the planned one.
   */
  useEffect(() => {
    if (!ends) return
    const timer = setTimeout(() => {
      ensureCover(ends.a, ends.b).catch((e: unknown) =>
        report('loading roads and water along the shown line', e),
      )
    }, 300)
    return () => clearTimeout(timer)
  }, [ends, version.attempt])

  const cover = useMemo(
    () => (ends && samples ? coverAlong(ends.a, ends.b, samples) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [ends, samples, version.cover, version.terrain],
  )

  /** Which ends stand on a roof rather than on the ground, so the panel can say so. */
  const onRoof = useMemo(
    () =>
      ends && {
        a: onBuilding(ends.a.e, ends.a.n),
        b: onBuilding(ends.b.e, ends.b.n),
      },
    [ends],
  )

  return {
    wings, canopy, surfaceFailure, assumedRoof, earthMoved, cover, onRoof,
    rereadSurface: () => {
      if (!ends) return
      rereadSurface(ends.a, ends.b, measuredHalfWidth(c!.length, params)).catch((e: unknown) =>
        report('asking for the surface model again', e),
      )
    },
  }
}
