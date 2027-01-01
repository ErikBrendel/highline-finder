import { useEffect, useRef, useState } from 'react'
import { toUtm33, toWgs84 } from '../shared/geo.js'
import type { Pos } from '../shared/grid.js'
import type { Scene } from '../shared/scene.js'
import { DEFAULT_PARAMS as params } from '../pipeline/params.js'
import { optimizeFrame, scanMargin, startingSpacing } from './optimize.js'
import type { LatLon, LineSpec } from './planPoints.js'
import { emitProbes } from './probeOverlay.js'
import { report } from './report.js'
import { ensureTerrain, groundSampler, surfaceSampler } from './terrain.js'

/** How long the button keeps offering a wider search after a run ends. */
const OFFER_MS = 2000

interface Walk {
  line: LineSpec
  /** Its two ends on the grid, or null while there is nothing to optimise. */
  between: { a: Pos; b: Pos } | null
  sagRatio: number
  scene: Scene
  onStep: (ends: { a: LatLon; b: LatLon }) => void
  onFailed: (e: unknown) => void
}

/**
 * The optimiser, run as an animation rather than to completion.
 *
 * The loop reads the live positions from a ref instead of taking `line` as a dependency: an
 * effect that both reads and writes the same state is how the app previously managed to feed
 * itself, and here it would do so sixty times a second rather than once.
 */
export function useOptimizer({ line, between, sagRatio, scene, onStep, onFailed }: Walk) {
  const [running, setRunning] = useState(false)
  /**
   * Reach of the run in progress, and the reach the button is offering next.
   *
   * The offer is the whole feature. One click asks "is there something better right here"; while a
   * run's offer still stands, clicking again doubles the reach, so spamming the button is a person
   * saying "look much further" without needing a second control to say it with. Let the offer lapse
   * and the next click is careful again.
   */
  const [reach, setReach] = useState(1)
  const [offer, setOffer] = useState<number | null>(null)
  const lineRef = useRef(line)
  lineRef.current = line

  /** Ends a run, however it ended, and puts the next reach up on the button. */
  const endRun = () => {
    setRunning(false)
    setOffer(reach * 2)
  }

  useEffect(() => {
    if (offer === null) return
    const timer = setTimeout(() => setOffer(null), OFFER_MS)
    return () => clearTimeout(timer)
  }, [offer])

  useEffect(() => {
    if (!running || !between) return
    let timer: ReturnType<typeof setTimeout>
    let stopped = false
    // Carried across ticks. Restarting it each frame would spend the frame re-walking the halving
    // ladder from a metre back down to a centimetre instead of moving the line -- see optimizeFrame.
    let spacing = startingSpacing(reach)

    const tick = async () => {
      if (stopped) return
      const live = lineRef.current
      if (!live.a || !live.b) return endRun()
      const [ae, an] = toUtm33(live.a.lat, live.a.lon)
      const [be, bn] = toUtm33(live.b.lat, live.b.lon)
      // Collected for the frame and handed over in one go, so the overlay rewrites its source once
      // per frame rather than once per measurement.
      const probes: number[] = []
      let advance
      try {
        advance = await optimizeFrame(
          { a: { e: ae, n: an }, b: { e: be, n: bn } },
          {
            origin: between,
            ground: groundSampler,
            surface: surfaceSampler,
            sagRatio,
            params,
            rig: line.rig,
            scene,
            reach,
            onProbe: (e, n) => probes.push(e, n),
            // One honeycomb, around wherever the walk has got to, before every scan it makes.
            // Nothing is fetched for ground the line never reaches, and a step that stays inside
            // the window it started in -- almost all of them -- asks for nothing.
            ensure: (plan, at) =>
              ensureTerrain(
                plan.a,
                plan.b,
                scanMargin(Math.hypot(plan.b.e - plan.a.e, plan.b.n - plan.a.n), at, params),
              ),
          },
          spacing,
        )
      } catch (e: unknown) {
        report('fetching elevation for the optimiser to walk over', e)
        if (stopped) return
        onFailed(e)
        return endRun()
      }
      if (stopped) return
      emitProbes(probes)
      if (!advance) return endRun()
      spacing = advance.spacing
      const { plan } = advance
      onStep({ a: toWgs84(plan.a.e, plan.a.n), b: toWgs84(plan.b.e, plan.b.n) })
      timer = setTimeout(() => void tick(), 100)
    }

    timer = setTimeout(() => void tick(), 0)
    return () => {
      stopped = true
      clearTimeout(timer)
    }
    // `between` is read once, as the origin the wander is measured from, so it is deliberately not
    // a dependency -- otherwise every step would restart the run and reset that origin. `reach` is
    // set in the same click that starts the run, so it is already current when this effect runs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [running, sagRatio, line.rig])

  return {
    running,
    offer,
    toggle: () => {
      if (running) return endRun()
      setReach(offer ?? 1)
      setOffer(null)
      setRunning(true)
    },
    stop: () => setRunning(false),
    /** Takes the offer of a wider search back. */
    withdraw: () => setOffer(null),
  }
}
