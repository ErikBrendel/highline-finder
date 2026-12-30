/**
 * What the search, the planner and the viewer agree on. Which part of a found line is published,
 * and in what shape, is in foundLines.ts.
 *
 * Height convention throughout: metres above sea level in DHHN2016, never metres above ground,
 * unless a field says "clearance".
 */

export interface Params {
  /**
   * Range a ground anchor's attachment point may sit in, above the terrain. The line does not
   * have to leave at a fixed height: at a clean edge it can be rigged at ground level, or raised
   * on an A-frame. That slack is what lets two anchors of unequal ground height produce a level
   * line, so it is a search dimension, not a constant.
   */
  aFrameMin: number
  aFrameMax: number
  /**
   * Largest tolerated height difference between the two attachment points, as a fraction of
   * span. 0.03 means 1.5 m over 50 m and 15 m over 500 m. An offlevel line is harder to rig, walks
   * unevenly and loads the low anchor more, so this is a hard constraint rather than a penalty.
   */
  maxOffLevelRatio: number
  /** Line must clear bare terrain by at least this much, on the interior of the span. */
  minClearance: number
  /**
   * What it owes open water instead, which is less. A fall into a lake is the ordinary end of a
   * session; a fall onto ground is not. Islands are ground -- see shared/water.ts.
   */
  waterClearance: number
  /**
   * Extra clearance demanded above `minClearance` where the line passes over traffic, per class.
   *
   * A hard constraint, like terrain clearance and unlike canopy: a line six metres over a
   * Bundesstraße is not something anyone rigs, whatever else is right about it. The extras rather
   * than the totals, because the base figure is the same rule the rest of the span is held to and
   * only the surcharge is about what is underneath.
   */
  roadClearance: Record<RoadTier, number>
  /**
   * Distance from each anchor within which {@link minClearance} is NOT required.
   * Necessary because at the anchor the line sits at most `aFrameMax` above ground, and possibly
   * at ground level, so any whole-span clearance requirement would reject every line.
   */
  anchorZone: number
  /** Deepest air gap must reach this, else it is a lowline. Set 0 to keep everything. */
  minExposure: number
  minLength: number
  maxLength: number
  /** Midspan sag as a fraction of length. Fixed ratio, not a tension model. */
  sagRatio: number
  /**
   * Half-width at midspan of the band clearance is measured across, as a fraction of span.
   *
   * A line is not a ray. Wind and a walker's own weight push it sideways, and a tensioned line
   * deflects by `F*L/(4*T)` whichever direction the load points -- so a side excursion is a sag
   * turned through ninety degrees, and belongs in the same units as one. The band is a lens: zero
   * half-width at each anchor, where the line is pinned, widest in the middle. That it shares the
   * sag curve's shape is a consequence of both being pinned at the same two points, not a reason to
   * derive one from the other; the loads differ, so the ratios do.
   *
   * 0 measures the bare centreline, which is what this did before.
   */
  sideClearanceRatio: number
  /**
   * Most lateral samples per side at one station. The step grows past this rather than the count.
   */
  sideSamplesPerSide: number
  /** Grid spacing of candidate anchor positions. */
  anchorStep: number
  /** Number of angular sectors in the openness bitmask. */
  sectorCount: number
  /**
   * Omnidirectional prefilter: the terrain must fall this far below the line's attachment point
   * somewhere within `dropSearchRadius`. Every highline needs air under it at some point, and a
   * point with nothing deep enough anywhere nearby cannot produce one in any direction.
   */
  minDropDepth: number
  /**
   * Radius searched for that drop. Half of `minLength` is the natural choice: for a span of length
   * L the deepest point is at most L/2 from the nearer anchor, so at the shortest allowed length
   * this is exactly what one end must see. Requiring it of *both* ends is the deliberate lossy part
   * -- it drops lines whose only air sits close to one anchor.
   */
  dropSearchRadius: number
  /** How far out the per-direction scan checks before leaving the rest to the full profile test. */
  nearProbeLength: number
  /**
   * Minimum rate at which terrain must fall away in a usable direction.
   *
   * A line leaves its anchor descending: for a level span of length L at sag ratio r its height at
   * distance d is `anchorH - 4*r*d*(1 - d/L)`, so the initial descent is between 2*r (when d is
   * near midspan) and 4*r (for a span much longer than d). 2*sagRatio is the middle of that, and
   * raising it toward 4*sagRatio makes the scan stricter, faster and lossier.
   *
   * Note this interacts with `minDropDepth`: requiring 8 m of drop within a 25 m radius already
   * implies a ~32% local slope, far steeper than this envelope, so for smoothly falling terrain the
   * drop test binds first. What this test actually earns its keep on is obstructions -- a berm or
   * spoil heap between the anchor and the drop, which no slope or depth test can see.
   */
  minFallSlope: number
  /** Spacing of samples along a candidate line. */
  profileStep: number
  /**
   * Two lines count as the same when both endpoints are within this distance. Must be a
   * multiple of `anchorStep` to have any thinning effect.
   */
  dedupRadius: number
  /**
   * Local refinement of anchor positions after deduplication. Each end may move up to
   * `refineRadius` from where the lattice put it, searched on a `refineStep` grid, for at most
   * `refineIterations` coordinate-descent passes. 0 disables refinement.
   */
  refineRadius: number
  refineStep: number
  refineIterations: number
  /**
   * Most canopy a line may run through before it is rejected outright, as a fraction of the span's
   * interior.
   *
   * Canopy is otherwise scored rather than enforced, on purpose: a line clipping the tops of a few
   * trees is still worth reporting, with its blockage stated, because the surface model is a single
   * epoch and trees get felled. But a line that is inside a forest for most of its length is not a
   * highline anyone could rig, and reporting it as a candidate is noise rather than information.
   */
  maxCanopyBlocked: number
  /** Resolution the coarse pre-pass measures terrain at, in metres. */
  maskRes: number
  /** Radius the coarse drop is measured over. Scaled up from dropSearchRadius, see tiles.ts. */
  maskRadius: number
  /**
   * Fall the coarse pass demands before full-resolution data is fetched, in metres. 0 disables the
   * pre-pass entirely.
   *
   * Deliberately far below the anchor scan's own 10 m: downsampling averages, so a coarse cell
   * under-reports the drop inside it, and a narrow feature can be erased completely. This is a
   * lossy filter by nature -- measured at 64 m, a 4 m threshold keeps ~97% of candidate endpoints
   * for half the area, and a 12 m threshold keeps ~84% for a quarter.
   */
  maskMinDrop: number
  /**
   * Fraction of a tile's coarse cells that must pass before the tile is worth fetching.
   *
   * A single passing cell is noise -- a ditch or a field edge -- and taking it as evidence pulled
   * in whole flat kilometres. A fraction rather than a count so the rule keeps its meaning if
   * `maskRes` changes.
   */
  maskMinCoverage: number
  /** Samples kept in the serialised profile, to bound output size. */
  profilePoints: number
}

/**
 * What a line's two anchors stand on. The search finds natural lines only, an urban one is always
 * planned by hand.
 *
 * Two buckets and not three. A roof at one end was its own class for a while, on the theory that
 * half a building is half the problem; it is not. Either end being a roof means finding an owner,
 * asking for the roof and rigging off a structure, and the natural end saves none of that.
 */
export type LineKind = 'natural' | 'urban'

/**
 * Traffic classes, by how much air a line over them needs. See shared/roads.ts for what falls into
 * each and why, and `Params.roadClearance` for the metres.
 */
export const ROAD_TIERS = ['path', 'cycle', 'street', 'road', 'highway'] as const

export type RoadTier = (typeof ROAD_TIERS)[number]

/** One place a line passes over -- or close beside -- something that carries traffic. */
export interface Crossing {
  /** Distance from anchor A along the span, at the tightest point. Where the chart puts the icon. */
  d: number
  /**
   * The stretch of the span this road is inside the band for, as distances from anchor A.
   *
   * A range rather than `d` plus a half-width, because two different things put a road under the
   * line for a stretch of it: a shallow-angle crossing occupies far more of the span than the
   * carriageway is wide, and a road running *beside* the line is under the band for as long as it
   * stays there without ever crossing at all.
   */
  from: number
  to: number
  /**
   * How far the road's near kerb sits from the centreline at `d`, in metres. 0 when the span
   * actually passes over it.
   *
   * Not a discount: a road inside the band is owed its full clearance wherever in the band it is,
   * because that is the whole reason for the band. It is here so the chart and the violation text
   * can say the line passes *beside* something rather than over it.
   */
  offset: number
  /** The OSM value, so the chart can name what it drew. */
  kind: string
  /** Which clearance class it falls in. The metres come from `Params.roadClearance`. */
  tier: RoadTier
  /**
   * Height of the road surface itself, sampled on the road rather than under the line: pairs of
   * distance from anchor A and height, in order along the stretch.
   *
   * The clearance a road demands is owed to the road, and once a crossing can sit off to the side
   * the two are not the same place: a span leaving a roof with a street passing three metres beside
   * it would otherwise have its clearance over that street measured down from the roof. A profile rather
   * than one number, because a path climbing across the band is only high at its high end.
   *
   * Absent when the crossing was found without an elevation model to hand, as the unit tests do;
   * the centreline profile is then read instead, which is what this used to do everywhere.
   */
  heights?: [number, number][]
  /**
   * Traffic on a bridge deck, so the clearance is owed to the deck rather than to the ground under
   * it. The terrain model is bare earth and has no bridge in it; the surface model does.
   */
  onBridge: boolean
}

export interface AnchorOut {
  lat: number
  lon: number
  /** EPSG:25833 easting / northing. */
  e: number
  n: number
  /** Terrain height. */
  ground: number
  /** Height the line actually attaches at, chosen within the allowed range. */
  anchor: number
  /** How far the attachment sits above the terrain: `anchor - ground`. */
  aFrame: number
}

/**
 * A stored profile: only the two measured series, as parallel arrays.
 *
 * Sample spacing and line height are derived on load, so they are not stored -- see packProfile.
 * Samples are evenly spaced from anchor A to anchor B inclusive.
 */
export interface StoredProfile {
  ground: number[]
  /** Top of vegetation / structures (bDOM), clamped to never fall below `ground`. */
  surface: number[]
  /**
   * Worst terrain anywhere across the band at each sample, which is what clearance is measured
   * against. Absent when it is the centreline everywhere, so a run at `sideClearanceRatio: 0`
   * stores exactly what it always did.
   */
  groundMax?: number[]
  /**
   * The same for the surface model. Drawn, never scored: canopy stays a centreline measurement.
   *
   * Vegetation beside the line is worth *seeing* -- it is how you tell a line threading two pines
   * from one over a clearing -- but the surface model carries a 21-month epoch mismatch and
   * photogrammetric noise, and canopy is a score rather than a gate for exactly that reason.
   * Widening it would compound a soft measurement instead of sharpening a hard one.
   */
  surfaceMax?: number[]
  /**
   * Clearance each sample is held to, where it is not the ordinary `minClearance` -- which in
   * practice means the stretch over open water. Absent when the whole span owes the usual figure.
   *
   * Stored rather than re-derived because the browser rescores at a user-chosen sag without the
   * water layer to hand, exactly as it cannot re-derive a road it does not know is there.
   */
  needed?: number[]
}

export interface ProfileSample {
  /** Distance from anchor A along the span. */
  d: number
  ground: number
  /** Top of vegetation / structures (bDOM), clamped to never fall below `ground`. */
  surface: number
  /** Worst terrain across the band here. Equal to `ground` when the band has no width. */
  groundMax: number
  /** Worst surface across the band here. Equal to `surface` when the band has no width. */
  surfaceMax: number
  /** Height of the sagging line. */
  line: number
  /** Half-width of the band at this station, for drawing it. */
  halfWidth: number
  /** Clearance this sample is held to: less over open water. See shared/water.ts. */
  needed: number
}

export interface ScoreParts {
  exposure: number
  length: number
  canopy: number
  margin: number
  level: number
}

export interface Candidate {
  id: string
  kind: LineKind
  a: AnchorOut
  b: AnchorOut
  /** Horizontal span. */
  length: number
  /** Compass bearing A to B, degrees. */
  bearing: number
  /** Midspan sag used for this line. */
  sag: number
  /** Height difference between the attachment points. */
  offLevel: number
  /** offLevel as a fraction of length. Always <= maxOffLevelRatio. */
  offLevelRatio: number
  /**
   * Smallest gap between the line and the worst thing anywhere across the band, on the interior.
   *
   * A true gap in metres, so it can sit below `minClearance` where the line runs over open water
   * and is held to `waterClearance` instead. What a candidate satisfies is that every sample beat
   * whatever *it* was held to; that margin is not stored, because nothing downstream re-decides
   * candidacy -- lines that failed are simply absent.
   */
  clearanceMin: number
  /** Largest line-to-terrain gap anywhere. How high the highline actually is. */
  exposure: number
  /** Smallest line-to-surface gap on the interior. Negative means the line runs into canopy. */
  canopyClearanceMin: number
  /** Fraction of interior samples where the line is below the canopy. */
  canopyBlockedFraction: number
  /** 0-100, see scoreCandidate in lines.ts. */
  score: number
  scoreParts: ScoreParts
  /**
   * Loosest sag at which this line still clears the terrain, as a fraction of span.
   *
   * Stored because it is the one thing the profile was needed for that applies to every line at
   * once: it lets the sag control filter the whole dataset exactly, without a profile per line.
   */
  maxSagRatio: number
  /**
   * Everything the line passes over that carries traffic, nearest anchor first. Absent means none.
   *
   * Stored rather than derived, unlike most of this: the browser re-scores at a user-chosen sag
   * without the raster, and it cannot re-derive a road it does not know is there. A handful of
   * entries on the minority of lines that cross anything, against re-fetching the road network for
   * every line opened.
   */
  crossings?: Crossing[]
  /**
   * Never present on a found line. It is working state while a line is being evaluated, and the slot
   * the browser fills in for the one line it is looking at, measured live from the elevation
   * service. The pipeline strips it: a profile per candidate was most of the file, and the viewer
   * only ever needs the one that is open -- at a far finer resolution than the search can afford.
   */
  profile?: StoredProfile
}
