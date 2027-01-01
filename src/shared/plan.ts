import type { Pos, Sampler } from './grid.js'
import { buildProfile, packProfile } from './profile.js'
import {
  chooseHeights,
  maxFeasibleSag,
  noFallZones,
  penaltyOf,
  rawMetricsAt,
  scoreOf,
  violationsOf,
  type Metrics,
  type Stretch,
} from './scoring.js'
import { lineKind, rigCost, rigRange, type Standing } from './anchoring.js'
import type { Scene } from './scene.js'
import type { Candidate, Params } from './types.js'
import { toWgs84, groundDistance } from './geo.js'

/** Id a planned line carries, so callers can distinguish it from a found candidate. */
export const PLANNED_ID = 'custom'

/**
 * Highest rig height the planner offers, a little above what the search allows.
 *
 * The search rigs off the ground with an A-frame, capped at `aFrameMax`. The planner reaches
 * slightly past that so a taller frame or a low anchor point can be tried by hand; anything over
 * `aFrameMax` is reported as a violation rather than silently accepted.
 */

/** Attachment heights above ground at each end, when the user sets them by hand. */
export interface RigHeights {
  a: number
  b: number
}

export interface PlannedLine {
  candidate: Candidate
  /** The measurement behind the candidate, which also knows where its tightest places are. */
  metrics: Metrics
  /** Hard constraints this line fails. Empty means the search would have accepted it. */
  violations: string[]
  /**
   * Score points those failures cost, already subtracted from `candidate.score`. 0 when there are
   * none, and the two always agree: no violation is free and nothing else is charged for.
   */
  penalty: number
  /**
   * Where a fall would reach the ground, measured on this line at this sag. Clearance is waived
   * here instead of at the search's fixed `anchorZone`, so a hand-placed line fails on clearance
   * only where it rests on the ground midspan.
   */
  noFall: Stretch[]
  /** The span less its no-fall zones: what is actually walked. */
  walk: number
}

/** By how much a line's no-fall zones exceed half of it, as a share of its length. 0 for one that is mostly walked over air. */
export const groundedShare = ({ candidate, walk }: PlannedLine): number => Math.max(0, 0.5 - walk / candidate.length)

/**
 * A height to stand an anchor on when the survey has not covered the ground under it.
 *
 * Without one there is no span to draw at all: the whole line's elevation hangs off its two
 * attachment heights, so a single unmeasured anchor used to mean an empty chart -- which is most of
 * the time an anchor is being dragged, since dragging is the act of moving it somewhere new.
 *
 * Three guesses, in order of how much they are worth:
 *
 *   - One end measured: the other copies it, which draws the span level. A level line is the one
 *     assumption that adds nothing of its own -- any other offset would be inventing a slope.
 *   - Neither end measured: the mean of whatever ground the span does cross, so the line sits in
 *     the terrain that is on screen rather than above or below all of it.
 *   - Nothing measured anywhere: zero, and the span floats over an empty chart. Honest enough,
 *     since there is nothing for it to be wrong about.
 *
 * The guess reaches the chart and nothing else. `Candidate.a.ground` keeps the measured value, NaN
 * and all, so every figure derived from the anchor reads as unknown instead of as a survey reading.
 */
const GROUND_SCAN = 32

function standOn(a: Pos, b: Pos, gA: number, gB: number, ground: Sampler): [number, number] {
  if (!Number.isNaN(gA)) return [gA, gA]
  if (!Number.isNaN(gB)) return [gB, gB]
  let sum = 0
  let seen = 0
  for (let i = 0; i <= GROUND_SCAN; i++) {
    const t = i / GROUND_SCAN
    const v = ground.sample(a.e + (b.e - a.e) * t, a.n + (b.n - a.n) * t)
    if (!Number.isNaN(v)) {
      sum += v
      seen++
    }
  }
  const mean = seen ? sum / seen : 0
  return [mean, mean]
}

/** What a line whose span crosses no measured ground at all knows about itself: nothing. */
const NOTHING_MEASURED: Metrics = {
  clearanceMin: NaN,
  clearanceMargin: NaN,
  clearanceMarginAt: NaN,
  clearanceMarginNeeded: NaN,
  exposure: NaN,
  canopyClearanceMin: NaN,
  canopyBlockedFraction: NaN,
  clearanceDeficit: 0,
  anchorZoneDeficit: 0,
  crossingDeficit: 0,
  worstCrossing: -1,
  worstClearance: NaN,
}

/**
 * Measures an arbitrary user-placed line, whether or not it qualifies.
 *
 * The counterpart to evaluateLine in the pipeline, and deliberately built from the same parts --
 * same height selection, same profile sampling, same metrics, same score -- so a hand-placed line's
 * numbers can be compared directly against a found candidate's rather than approximately.
 *
 * The two differences are both intentional. Heights are chosen with an unbounded offlevel budget,
 * so a mismatched pair reports how far off level it is instead of being refused. And nothing is
 * rejected: failures come back as `violations` for display, because "why does this spot not work"
 * is as useful an answer as a list of spots that do.
 *
 * Pass `rig` to set the attachment heights by hand instead of taking the best available pair.
 */
export function planLine(
  a: Pos,
  b: Pos,
  ground: Sampler,
  surface: Sampler,
  sagRatio: number,
  p: Params,
  rig: RigHeights | null = null,
  /** The city model and the road network. Empty measures bare elevation, as the tests do. */
  scene: Scene = {},
  /**
   * Whether to measure a line the elevation service has only partly covered.
   *
   * Off by default, and the optimiser depends on that: it reads this function's null as "not a
   * line" and skips the position, which is how an anchor is kept out of ground nothing is known
   * about. Turning it on there would let a walk wander into a gap and score it as clear air.
   *
   * The panel turns it on, and for the panel a line is never nothing: a chart of most of a line
   * beats a spinner over all of it, and a dragged anchor is in ground still being fetched most of
   * the time it is moving. It goes as far as standing an anchor on a height nobody has measured --
   * see `standOn` -- so that the span itself always draws.
   *
   * What came back partial is not reported separately: the profile carries a NaN at every station
   * that was not measured, and the first and last of those are the anchors, which is the same fact
   * and the one thing that draws the chart. Every figure on a partial line describes only the
   * ground that was seen, and describes it optimistically -- a clearance minimum cannot see into a
   * stretch it never read, and the hill that would have set it may be exactly there. Anything
   * showing those numbers has to say so.
   */
  {
    tolerateGaps = false,
    canopyKnown = true,
  }: {
    tolerateGaps?: boolean
    /**
     * Whether a surface model actually covers this ground.
     *
     * False outside the four state surveys that publish one. There the app fills the surface in
     * from the terrain so every series stays finite -- see terrain.ts -- which leaves `surface`
     * equal to `ground`, and every canopy figure derived from it is the terrain figure wearing a
     * canopy label. On a line above the ground that reads as "nothing standing here, measured";
     * on one below it, as a hundred per cent of a span spent inside trees that were never looked
     * for. Both are the same lie and it is told at every station of every line in two thirds of
     * the country.
     */
    canopyKnown?: boolean
  } = {},
): PlannedLine | null {
  const measuredA = ground.sample(a.e, a.n)
  const measuredB = ground.sample(b.e, b.n)
  const blind = Number.isNaN(measuredA) || Number.isNaN(measuredB)
  if (blind && !tolerateGaps) return null

  const length = groundDistance(a.e, a.n, b.e, b.n)
  if (length < 1) return null

  const [gA, gB] = blind ? standOn(a, b, measuredA, measuredB, ground) : [measuredA, measuredB]

  const onRoofA = scene.roofs?.covers(a.e, a.n) ?? false
  const onRoofB = scene.roofs?.covers(b.e, b.n) ?? false
  const rangeA = rigRange(onRoofA, p)
  const rangeB = rigRange(onRoofB, p)
  const h = rig
    ? { hA: gA + rig.a, hB: gB + rig.b, offLevel: Math.abs(gA + rig.a - (gB + rig.b)) }
    : chooseHeights(
        gA + rangeA.min,
        gA + rangeA.max,
        gB + rangeB.min,
        gB + rangeB.max,
        Infinity,
      )
  if (!h) return null

  const profile = buildProfile(a, b, h.hA, h.hB, length, ground, surface, p, scene)
  if (!tolerateGaps && profile.some((s) => Number.isNaN(s.ground))) return null

  const stored = packProfile(profile, p)
  const noFall = noFallZones(stored, length, h.hA, h.hB, sagRatio, p)
  // A footpath or cycle path beside an anchor is walked round or taped off.
  const besideAnchors = [
    { from: 0, to: p.anchorZone },
    // A crossing at B can be rounded to just past the end.
    { from: length - p.anchorZone, to: Infinity },
    ...noFall.filter((z) => z.from === 0 || z.to > length - 0.5),
  ]
  const crossings = (scene.roads?.crossings(a, b, p, { ground, surface }) ?? []).filter(
    (x) => (x.tier !== 'path' && x.tier !== 'cycle') || !besideAnchors.some((z) => x.d >= z.from && x.d <= z.to),
  )
  // Null means not one station along the span was measured, which for a tolerant caller is a line
  // whose figures are unknown rather than a line that does not exist. NaN says unknown where zero
  // would say measured-and-fine, and the charges are zero because nothing seen is nothing to charge.
  const raw =
    rawMetricsAt(stored, length, h.hA, h.hB, sagRatio, p, crossings, 'measured') ??
    (tolerateGaps ? NOTHING_MEASURED : null)
  if (!raw) return null
  // The same NaN, for the same reason, one step further out: nobody looked above this ground, so
  // the two canopy figures say so rather than restating the terrain. Everything downstream already
  // reads NaN as unknown -- the panel dashes the row, `violationsOf` raises no canopy fault, and
  // `scoreOf` leaves the component uncharged instead of crediting it.
  const m =
    canopyKnown ? raw : { ...raw, canopyClearanceMin: NaN, canopyBlockedFraction: NaN }

  const r2 = (v: number) => Math.round(v * 100) / 100
  const { score, parts } = scoreOf(length, h.offLevel, m, p)
  // The one failure no anchor move can undo, so it is charged here rather than inside scoreOf: it
  // is a property of the rig setting, not of the terrain the search is walking over.
  // Canopy at the anchor itself, which is what says whether a raised rig is up a tree or up a mast.
  // Read nearest rather than interpolated, for the reason samplePatch does: two samplings of one
  // field disagree by metres on a steep slope, and nothing can tell that apart from a stand of trees.
  const standA: Standing = { onRoof: onRoofA, canopy: canopyAt(a, gA, surface) }
  const standB: Standing = { onRoof: onRoofB, canopy: canopyAt(b, gB, surface) }
  const rigCharge = rigCost(h.hA - gA, standA, p) + rigCost(h.hB - gB, standB, p)
  const wa = toWgs84(a.e, a.n)
  const wb = toWgs84(b.e, b.n)
  return {
    candidate: {
      id: PLANNED_ID,
      kind: lineKind(onRoofA, onRoofB),
      // The *measured* ground, so an assumed one reads as unknown rather than as a survey figure.
      // `anchor` is the height the span is actually drawn at, assumed or not, because the chart has
      // to put the line somewhere and that is where it put it.
      a: { ...wa, e: a.e, n: a.n, ground: r2(measuredA), anchor: r2(h.hA), aFrame: r2(h.hA - measuredA) },
      b: { ...wb, e: b.e, n: b.n, ground: r2(measuredB), anchor: r2(h.hB), aFrame: r2(h.hB - measuredB) },
      length: Math.round(length * 10) / 10,
      bearing: Math.round((Math.atan2(b.e - a.e, b.n - a.n) * 180) / Math.PI + 360) % 360,
      sag: r2(sagRatio * length),
      offLevel: r2(h.offLevel),
      offLevelRatio: Math.round((h.offLevel / length) * 10000) / 10000,
      clearanceMin: r2(m.clearanceMin),
      exposure: r2(m.exposure),
      canopyClearanceMin: r2(m.canopyClearanceMin),
      canopyBlockedFraction: Math.round(m.canopyBlockedFraction * 1000) / 1000,
      // Deliberately not rounded, unlike a found candidate's: the optimiser ranks on this, and at
      // one decimal a gentle slope reads as flat and the walk stops after its first step.
      score: score - rigCharge,
      scoreParts: parts,
      maxSagRatio: maxFeasibleSag(stored, length, h.hA, h.hB, p, crossings, 'measured'),
      crossings,
      profile: stored,
    },
    metrics: m,
    violations: violationsOf(m, length, h.offLevel, p, crossings),
    penalty: penaltyOf(m, length, h.offLevel, p) + rigCharge,
    noFall,
    walk: Math.max(0, length - noFall.reduce((sum, z) => sum + z.to - z.from, 0)),
  }
}

/**
 * How far vegetation reaches above the ground an anchor stands on, or zero.
 *
 * Zero rather than NaN wherever the answer is not known -- no surface model, or ground the survey
 * has not covered -- because the question `rigCost` asks it is "is there a tree to climb here", and
 * "nothing known" has to answer no. Guessing a tree would price a mast as a climb.
 */
function canopyAt(at: Pos, ground: number, surface: Sampler): number {
  const top = surface.nearest(at.e, at.n)
  if (Number.isNaN(top) || Number.isNaN(ground)) return 0
  return Math.max(0, top - ground)
}
