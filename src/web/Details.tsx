import { type CSSProperties, type ReactNode, useEffect, useRef, useState } from 'react'
import { DEV_MODE } from './devMode.js'
import type { Candidate, LineKind, Params, ProfileSample } from '../shared/types.js'
import type { PlannedLine, RigHeights } from '../shared/plan.js'
import { TRUNK_FRACTION, rigMeans, rigRange, type Standing } from '../shared/anchoring.js'
import type { Cover } from './landcover.js'
import { MOVED_DEPTH, type Canopy } from './terrain.js'
import { ASSUMED_HEIGHT } from './footprints.js'
import { ProfileChart, type Wings } from './ProfileChart.js'
import { CHART_NARROW, CHART_WIDE } from './profileShape.js'
import { FallDepthSlider } from './FallDepth.js'
import { Slider, type SliderBand } from './Slider.js'
import {
  NEIGHBOURHOOD,
  PLANNED_REFINE_RADIUS,
  PLANNED_REFINE_FINEST,
  PLANNED_REFINE_RINGS,
  PLANNED_REFINE_START,
} from './optimize.js'
import { PLANNED_MAX_SPAN, spanGeometry, type LatLon } from './planPoints.js'
import { toUtm33 } from '../shared/geo.js'
import type { Pos } from '../shared/grid.js'
import { Terrain3D, type Companion } from './Terrain3D.js'
import { useMedia } from './useMedia.js'

const DASH = '—'

/**
 * What the button is about to do, in enough detail to trust or distrust the result.
 *
 * Long on purpose. A button that silently moves your line somewhere else has to say how it chose,
 * because "optimise" could mean anything from a global search to a single nudge, and this is much
 * closer to the nudge.
 */
/**
 * How far the rig slider reaches, which follows what is standing there rather than a constant.
 *
 * The old cap was two metres, which is the right range for the only anchor the search knows how to
 * rig -- and useless for the ones a person can. A wood asks for its own height and a little over,
 * an open field asks for enough to stand something in, and either way a value already set is inside
 * the range so a link cannot open on a thumb pinned to the end.
 */
const RIG_FLOOR = 3

function rigCeiling(s: Standing, value: number): number {
  const top = Math.max(RIG_FLOOR, s.canopy * 1.25, Number.isFinite(value) ? value : 0)
  // To a whole metre, so the track's own scale does not jitter as an anchor is dragged.
  return Math.ceil(top)
}

/**
 * The track's stretches, in the same colours the profile and the 3D scene use for the same things.
 *
 * Four of them, and any may be empty: a roof has no trunk and no crown, an open field has neither
 * either, and where there is no surface model the canopy is unknown and reads as none. An empty band
 * takes no width, which is the honest picture -- there is nothing to climb there.
 */
function rigBands(s: Standing, p: Params, max: number): SliderBand[] {
  const free = rigRange(s.onRoof, p).max
  const trunk = Math.max(free, TRUNK_FRACTION * s.canopy)
  const crown = Math.max(trunk, s.canopy)
  return [
    { to: free, color: 'var(--ground)' },
    { to: trunk, color: 'var(--canopy)' },
    { to: crown, color: 'var(--crown)' },
    { to: max, color: 'var(--brought)' },
  ]
}

/**
 * What the height under the thumb would take, in words, with the figure that justifies it.
 *
 * The colour says which band; this says why that band is where it is. "Twelve metres" means nothing
 * without the twenty-four metre canopy it is half of, and on ground with nothing standing on it the
 * useful sentence is that there is nothing standing on it.
 */
function rigWords(height: number, s: Standing, p: Params): string | null {
  if (!Number.isFinite(height)) return null
  const h = height.toFixed(1)
  const canopy = s.canopy.toFixed(0)
  switch (rigMeans(height, s, p)) {
    case 'edge':
      return null
    case 'aFrame':
      return null
    case 'trunk':
      return `${h} m up — inside the lower half of a ${canopy} m canopy, so a trunk to climb`
    case 'crown':
      return `${h} m up — the thin top of a ${canopy} m canopy, where a trunk may not hold`
    default:
      return s.onRoof
        ? `${h} m above the roof — something you would build up there`
        : s.canopy > 0
          ? `${h} m up — above the ${canopy} m standing here, so a mast rather than a tree`
          : `${h} m up with nothing standing here — a mast, scaffold or crane`
  }
}

/**
 * The heights worth a button at one end, given what is standing there.
 *
 * Only what exists: a roof has no A-frame to offer and an open field has no trunk, and a button
 * that sets the same height as the one beside it teaches nothing. `level` comes last because it is
 * the only one that depends on the far end rather than on this ground.
 */
function rigPresets(
  which: 'a' | 'b',
  s: Standing,
  p: Params,
  level: number | null,
): { label: string; to: number; title: string }[] {
  const free = rigRange(s.onRoof, p).max
  const out = [
    { label: s.onRoof ? 'roof' : 'ground', to: 0, title: 'Rigged off what it stands on' },
  ]
  if (free > 0) {
    out.push({ label: 'frame', to: free, title: `${free} m — the tallest A-frame worth carrying in` })
  }
  // A canopy barely taller than the frame has no climb in it worth naming.
  if (s.canopy > free + 2) {
    const trunk = TRUNK_FRACTION * s.canopy
    out.push({ label: 'trunk', to: trunk, title: `${trunk.toFixed(1)} m — half of a ${s.canopy.toFixed(0)} m canopy` })
    out.push({ label: 'top', to: s.canopy, title: `${s.canopy.toFixed(0)} m — the top of the canopy here` })
  }
  if (level !== null) {
    out.push({
      label: 'level',
      to: level,
      title: `${level.toFixed(1)} m — puts this anchor level with ${which === 'a' ? 'B' : 'A'}`,
    })
  }
  return out
}

function optimizeHelp(offer: number | null): string {
  const reach = offer ?? 1
  const spacing = PLANNED_REFINE_START * reach
  const lines = [
    'Hill-climb both anchors toward a better score, one at a time.',
    '',
    `Each step scans ${NEIGHBOURHOOD.length} positions around anchor A — a hexagonal patch of a ` +
      `triangular lattice, ${PLANNED_REFINE_RINGS} rings out — and moves it to the best one, if ` +
      `any beats where it stands. Then the same for B, against A’s new position. ` +
      `${NEIGHBOURHOOD.length * 2} ` +
      'candidate lines per step, not the square of that: the two ends are scanned separately, so ' +
      'a move that only helps if both ends make it together is invisible to it.',
    '',
    'Scanning a patch rather than a ring of directions means each step chooses how far to move as ' +
      'well as which way, so it strides out where the ground rewards it and shortens up near the ' +
      'top.',
    '',
    `The lattice starts at ${spacing.toFixed(1)} m and halves whenever the scan stalls, down to ` +
      `${PLANNED_REFINE_FINEST * 100} cm — so a run arrives quickly and then settles at full ` +
      'resolution however coarsely it started. Each spacing runs until it has nothing left to ' +
      'find, however long that takes, and never goes back up.',
    '',
    `A centimetre because the elevation is a 1 m grid read by interpolation: everywhere except a ` +
      'cell’s centre, the height under the line is a guess between four measurements. This lattice ' +
      'is fine enough to stand on the measurements.',
    '',
    'It stops when even the finest patch makes things worse, or when both anchors are ' +
      `${PLANNED_REFINE_RADIUS * reach} m from where you put them.`,
    '',
    'Score here counts hard-constraint failures too, so a line running through terrain or a ' +
      'building is walked out of it before anything gets polished.',
    '',
    'This finds the top of the hill it is standing on, not the highest hill.',
    '',
    'The sparks on the map are the positions it measured, so you can see how far each run reached.',
  ]
  if (offer !== null) {
    lines.push(
      '',
      `Now offering ${offer}× reach. Click again while this lasts to double it — the same ` +
        `${NEIGHBOURHOOD.length} points spread over ${offer}× the ground, so a wider search but ` +
        'one that can miss something narrow between them on the way.',
    )
  }
  return lines.join('\n')
}

interface Props {
  /**
   * Null while a freshly placed line is still waiting for elevation. The panel renders anyway, with
   * the figures blank and the chart a placeholder, so placing a line has an immediate result
   * instead of a warning banner somewhere else on the page.
   */
  c: Candidate | null
  /**
   * Null while it is still being built.
   */
  profile: ProfileSample[] | null
  /** Ground beyond the anchors, for context behind the span. Null when there is none to be had. */
  wings: Wings | null
  /** Land cover per profile sample, or null when it is still loading or unavailable. */
  cover: Cover | null
  /** The run's parameters, for the clearance rule the chart draws. */
  params: Params
  /**
   * Whether the road network under the line is known yet.
   *
   * It has to be said out loud, because "no roads found" and "roads not checked" look identical on the
   * chart and only one of them means the line is safe to believe.
   */
  roadState: 'ok' | 'loading' | 'failed'
  /** Which ends stand on a building rather than on terrain. */
  onRoof: { a: boolean; b: boolean } | null
  /** Set for a line nobody here planned or kept: one the search found, or one that came with the link. */
  found: { name: string | null; linked: boolean } | null
  planned: PlannedLine | null
  /** Endpoints to fall back on before there is a measurement to read them from. */
  at: { a: LatLon; b: LatLon } | null
  /** Whether the line is drawn without ever being measured. */
  tooLong: boolean
  /** Why there is no chart, or null while one may still arrive. */
  failed: string | null
  /** Whether elevation is still arriving, which is what makes a gap in the chart temporary. */
  fetching: boolean
  /**
   * Where the canopy figures come from. Outside the states whose surface model a browser can read
   * they are the canopy map's estimate, and where even that failed the surface is taken to be the
   * ground, so the canopy figures describe a bare field. Either is only acceptable while it is said.
   */
  canopy: Canopy
  /** Whether a building under the line has a guessed height. See footprints.ts. */
  assumedRoof: boolean
  /** Whether terrain and surface model disagree under the line. See `earthMovedAlong`. */
  earthMoved: boolean
  /**
   * The sag this line is measured at, and the lowest it may go. A found line shares
   * it with the filter panel's slider.
   */
  sag: { pct: number; floor: number }
  onSag: (pct: number) => void
  /** Whether this line fills the window. Lives in the URL, so it is the App's to hold. */
  full: boolean
  onFull: (full: boolean) => void
  /** An anchor stepped in the 3D view. */
  onMoveAnchor: (which: 'a' | 'b', at: LatLon) => void
  optimizing: boolean
  /** Reach the button is offering for the next run, or null for the careful default. */
  offer: number | null
  onOptimize: () => void
  rig: RigHeights | null
  onRig: (r: RigHeights | null) => void
  /** Swap which end is A. See flipAnchors in App. */
  onFlip: () => void
  guideOpen: boolean
  onClose: () => void
  /** Saving the line, or where it is saved, and getting it into edit mode. */
  keep: ReactNode
  /** Whether anchors and rig may be changed; framed in hazard stripes when they may. */
  editable: boolean
  /** A saved line held in edit mode, which the card cannot be closed out of. */
  holding: boolean
  /** The spot's other lines, for the 3D view, and asking for one of them. */
  companions: Companion[]
  onCompanion: (index: number) => void
  /** What the 3D view shows beside this line, switched for the map as well. */
  lineSwitches: ReactNode
}

/** The anchor class in terms of the two ends, rather than the one word the filter uses. */
const KIND_TEXT: Record<LineKind, string> = {
  natural: 'ground to ground',
  urban: 'at least one end on a roof',
}

/**
 * Panel width in pixels, or null for whatever the stylesheet chooses.
 *
 * At module scope rather than in state so it survives the panel closing: picking a different line
 * unmounts this component, and having the panel snap back to its default every time would make the
 * setting useless. Not persisted -- it is a working preference for the session, not a setting.
 */
let preferredWidth: number | null = null

const posOf = ({ lat, lon }: LatLon): Pos => {
  const [e, n] = toUtm33(lat, lon)
  return { e, n }
}

/** Narrowest useful panel, and how much window has to stay visible beside the widest one. */
const MIN_WIDTH = 360
const KEEP_VISIBLE = 40

export function Details({
  c, profile, wings, cover, params, roadState, onRoof, planned, at, tooLong, failed, fetching,
  found, canopy, assumedRoof, earthMoved, sag, onSag, full, onFull, onMoveAnchor, optimizing, offer, onOptimize,
  rig, onRig, onFlip, guideOpen, onClose, keep, editable, holding, companions, onCompanion, lineSwitches,
}: Props) {
  /**
   * How much room the profile has, which is the only thing that decides how it is drawn.
   *
   * The same query the stylesheet uses for its narrow case, so the chart's own idea of narrow and
   * the page's cannot drift apart. The card takes it too: it is the same element at the same width
   * and the labels were the same four pixels tall there.
   */
  const chartBox = useMedia('(max-width: 720px)') ? CHART_NARROW : CHART_WIDE

  /**
   * The full-screen view of one line.
   *
   * Not remembered between lines. It is a thing you go into to look at one place and come out of,
   * like a photograph you hold up, and a panel that opened full every time would be in the way of
   * the map that got you here.
   */
  useEffect(() => {
    if (!full) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      // One Escape undoes one thing, topmost first. The guide listens on the window as well, so
      // without this the key would shut the guide and drop the full view out from behind it in the
      // same stroke. `guideOpen` stays true through the closing animation, which is what keeps a
      // second press from landing before the dialog is actually gone.
      if (guideOpen) return
      // Otherwise it leaves the full view rather than closing the line, which is the smaller undo
      // and so the one a key with no label should do.
      onFull(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [full, guideOpen])

  /**
   * Where the pointer is on the profile, shared with the 3D view below it.
   *
   * Held here because both views are this panel's children and neither is above the other: the
   * chart says where the pointer is and the scene marks it, and nothing outside this panel has any
   * use for the answer.
   */
  /**
   * What is standing at each anchor, which is what decides whether a raised rig is a climb or a
   * crane. Read from the profile's own first and last stations, since those *are* the anchors --
   * no extra sampling, and it follows the line as it is dragged.
   */
  const standingAt = (end: 'a' | 'b'): Standing => {
    const s = end === 'a' ? profile?.[0] : profile?.[profile.length - 1]
    const read = s && Number.isFinite(s.surface) && Number.isFinite(s.ground)
    return { onRoof: !!onRoof?.[end], canopy: read ? Math.max(0, s.surface - s.ground) : 0 }
  }

  /** Where the line stands, known before it is measured. */
  const standsAt = c ?? (at && { a: posOf(at.a), b: posOf(at.b) })

  /**
   * How high one end is rigged, or NaN.
   *
   * `aFrame` is measured against the ground the survey actually read, and over ground it has not
   * read there is none -- so it is NaN, and handing NaN to a range input is both a React warning
   * and a thumb in an arbitrary place. The set rig heights are preferred where there are any, since
   * those are a decision rather than a measurement and are known whatever the terrain is doing.
   */
  const rigAt = (end: 'a' | 'b') => rig?.[end] ?? c?.[end].aFrame ?? NaN

  /**
   * Sets one end's height, keeping the other where it is.
   *
   * Touching any of these controls is taking the heights by hand, so an end whose own height was
   * never measurable becomes a plain zero rather than staying unknown -- a pair with a NaN in it is
   * not a rig, and every reader of it would have to guess what half of one means.
   */
  const setEnd = (which: 'a' | 'b', v: number) => {
    const other = rigAt(which === 'a' ? 'b' : 'a')
    const kept = Number.isFinite(other) ? other : 0
    onRig(which === 'a' ? { a: v, b: kept } : { a: kept, b: v })
  }

  /**
   * The height that would put this end level with the other one, or null.
   *
   * Offlevel is scored, and levelling two independent sliders by hand is a game of nudging one and
   * watching a third number. Null where it cannot be had by *raising* this end: if the far anchor
   * is the lower of the two, the end that has to move is that one, and offering to drag this one
   * below its own ground would be offering nonsense.
   */
  const levelWith = (which: 'a' | 'b'): number | null => {
    const other = which === 'a' ? 'b' : 'a'
    const want = (c?.[other].anchor ?? NaN) - (c?.[which].ground ?? NaN)
    return Number.isFinite(want) && want > 0 ? want : null
  }

  /**
   * The top of each slider's scale, frozen while a thumb is being dragged.
   *
   * The ceiling follows what is standing there *and* the value already set, so that a link opening
   * at forty metres is not pinned to the end of its own track. Recomputed live that made the top of
   * the track run away from the thumb: every metre dragged raised the ceiling, so the end could
   * never be reached and the scale under the pointer kept changing. So it settles on release, which
   * is also when a new scale is least disruptive to read.
   */
  const [rigTop, setRigTop] = useState({ a: RIG_FLOOR, b: RIG_FLOOR })
  const [dragging, setDragging] = useState(false)
  useEffect(() => {
    if (dragging) return
    const next = {
      a: rigCeiling(standingAt('a'), rigAt('a')),
      b: rigCeiling(standingAt('b'), rigAt('b')),
    }
    setRigTop((cur) => (cur.a === next.a && cur.b === next.b ? cur : next))
  })

  /**
   * Release is watched on the window rather than on the input: a thumb dragged past the edge of the
   * panel is let go of somewhere else entirely, and the drag has to end there too. Same reason the
   * resize grip above does it this way.
   */
  useEffect(() => {
    if (!dragging) return
    const stop = () => setDragging(false)
    window.addEventListener('pointerup', stop)
    window.addEventListener('pointercancel', stop)
    window.addEventListener('keyup', stop)
    return () => {
      window.removeEventListener('pointerup', stop)
      window.removeEventListener('pointercancel', stop)
      window.removeEventListener('keyup', stop)
    }
  }, [dragging])

  /**
   * Which way the panel is changing size, or nothing.
   *
   * The grow used to be an animation on the full-screen rule itself, which meant it also ran on the
   * first paint -- so a shared link opening straight into that view played an expansion of a card
   * that had never been there. Only a *change* is worth animating, so the first paint is compared
   * against nothing and set aside.
   *
   * The way back is animated on the small card, since an element leaving the page cannot be
   * animated by CSS at all: what plays is the card arriving at a scale it shrinks out of, which
   * reads as the window collapsing into it.
   */
  const wasFull = useRef<boolean | null>(null)
  // Fetched while the card is read, so the full view opens on a scene.
  useEffect(() => void import('./scene3d.js'), [])
  const [sizing, setSizing] = useState<'grow' | 'shrink' | null>(null)
  useEffect(() => {
    const before = wasFull.current
    wasFull.current = full
    if (before === null || before === full) return
    setSizing(full ? 'grow' : 'shrink')
  }, [full])

  const [hoverAt, setHoverAt] = useState<number | null>(null)

  const [width, setWidth] = useState(preferredWidth)
  useEffect(() => {
    preferredWidth = width
  }, [width])

  /**
   * Drag the right edge to widen the panel.
   *
   * Set as a custom property rather than as `width`, so the narrow-screen rule in the stylesheet
   * still wins outright: on a phone the panel is the width of the screen and dragging it is neither
   * possible nor wanted. The chart inside is an SVG scaled to its container, so widening the panel
   * enlarges the profile in both directions without anything here knowing about it.
   */
  const widthVar = { '--details-w': width === null ? undefined : `${width}px` } as CSSProperties

  const startResize = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault()
    const grip = e.currentTarget
    const startX = e.clientX
    const startWidth = grip.parentElement?.getBoundingClientRect().width ?? MIN_WIDTH
    grip.setPointerCapture(e.pointerId)
    const move = (ev: PointerEvent) =>
      setWidth(
        Math.max(
          MIN_WIDTH,
          Math.min(window.innerWidth - KEEP_VISIBLE, startWidth + ev.clientX - startX),
        ),
      )
    const stop = () => {
      grip.removeEventListener('pointermove', move)
      grip.removeEventListener('pointerup', stop)
      grip.removeEventListener('pointercancel', stop)
    }
    grip.addEventListener('pointermove', move)
    grip.addEventListener('pointerup', stop)
    grip.addEventListener('pointercancel', stop)
  }

  /** Stations the elevation service has not covered. See planLine's `tolerateGaps`. */
  const unmeasured = profile?.filter((s) => Number.isNaN(s.ground)).length ?? 0
  const pctUnmeasured = profile?.length
    ? `${Math.max(1, Math.round((100 * unmeasured) / profile.length))} %`
    : ''
  /**
   * Whether the span is drawn at a height nobody measured.
   *
   * A worse thing to be missing than a gap in the middle, and worth its own sentence: a gap leaves
   * the line where it is and hides a stretch of what is under it, but an unmeasured anchor means
   * the line's own elevation was guessed and the whole curve could be sitting anywhere. The first
   * and last stations are the anchors, so the profile says this too -- see planLine's `standOn`.
   */
  const unread = (s: ProfileSample | undefined) => !!s && Number.isNaN(s.ground)
  const assumedEnd = { a: unread(profile?.[0]), b: unread(profile?.[profile.length - 1]) }
  const assumedEnds = Number(assumedEnd.a) + Number(assumedEnd.b)
  const ends = c ? { a: c.a, b: c.b } : at
  // Length needs no elevation, so it is shown before the measurement lands.
  const geom = c ?? (ends && spanGeometry(ends.a, ends.b))
  /**
   * A figure, or a dash where there is none.
   *
   * The NaN check covers a partially measured line: a metric with nothing behind it comes through
   * as NaN rather than as zero, precisely so it cannot be read as "measured, and fine". Checked on
   * the formatted string so every row gets it without seventeen separate guards.
   */
  const stat = (fn: (c: Candidate) => string) => {
    if (!c) return DASH
    const shown = fn(c)
    return shown.includes('NaN') ? DASH : shown
  }
  const pct = (v: number) => (v * 100).toFixed(0)

  const midspan = planned && c ? planned.noFall.filter((z) => z.from > 0.5 && z.to < c.length - 0.5) : []
  const rows: { label: string; value: string; neg?: boolean }[] = [
    {
      label: 'Walk (no-fall zones off)',
      value: planned && !unmeasured ? stat((c) => `${planned.walk.toFixed(0)} of ${c.length.toFixed(0)} m`) : DASH,
    },
    { label: 'Exposure (max air)', value: stat((c) => `${c.exposure.toFixed(1)} m`) },
    { label: 'Min terrain clearance', value: stat((c) => `${c.clearanceMin.toFixed(1)} m`) },
    {
      label: 'Min canopy clearance',
      value: stat((c) => `${c.canopyClearanceMin.toFixed(1)} m`),
      neg: !!c && c.canopyClearanceMin < 0,
    },
    {
      label: 'Canopy blocked',
      value: stat((c) => `${pct(c.canopyBlockedFraction)} %`),
      neg: !!c && c.canopyBlockedFraction > 0,
    },
    {
      label: 'Offlevel',
      value: assumedEnds > 0 ? DASH : stat((c) => `${c.offLevel.toFixed(1)} m · ${(c.offLevelRatio * 100).toFixed(1)} %`),
    },
    // Named here as well as shown per end below, because it is what the anchor filter splits on.
    { label: 'Anchors', value: stat((c) => KIND_TEXT[c.kind]) },
    {
      // A roof counts as ground, so this figure is the roof where an end stands on a building.
      label: 'Ground A / B',
      value: stat((c) => {
        const end = (v: number, roof: boolean) => `${v.toFixed(1)}${roof ? ' (roof)' : ''}`
        return `${end(c.a.ground, !!onRoof?.a)} / ${end(c.b.ground, !!onRoof?.b)} m`
      }),
    },
    // The full view has sliders for these; here they are a figure like any other.
    ...(full
      ? []
      : [
          {
            label: 'Rig height A / B',
            value: stat((c) => {
              const at = (end: 'a' | 'b') =>
                Number.isFinite(c[end].aFrame) ? `+${c[end].aFrame.toFixed(1)}` : DASH
              return `${at('a')} / ${at('b')} m`
            }),
          },
        ]),
    // What the score is made of, for tuning it.
    ...(DEV_MODE ? [{
      label: 'Score: exp / len / canopy / clear / level',
      // Dashed per component rather than through `stat`, which blanks a whole row at the first
      // NaN: the canopy is unknown everywhere without a surface model, and the four parts that
      // were measured are still worth reading.
      value: c
        ? (() => {
            const s = c.scoreParts
            return [s.exposure, s.length, s.canopy, s.margin, s.level]
              .map((v) => (Number.isNaN(v) ? DASH : pct(v)))
              .join('/')
          })()
        : DASH,
    }] : []),
  ]

  return (
    <div
      className="details"
      data-full={full || undefined}
      data-editing={editable || undefined}
      data-sizing={sizing ?? undefined}
      onAnimationEnd={() => setSizing(null)}
      style={widthVar}
    >
      <div
        className="grip"
        role="separator"
        aria-label="Resize panel"
        title="Drag to widen — double-click to reset"
        onPointerDown={startResize}
        onDoubleClick={() => setWidth(null)}
      />
      <div className="body">
      <div className="head">
        {/*
          * The span, not the score.
          *
          * The score exists to put twenty-two thousand lines in an order, and it is good at that --
          * it is the map's sort and the filter slider's subject. On one open line it answers a
          * question nobody asked: a single number mixing five things, printed in traffic-light
          * colours, which reads as a verdict on whether to rig. A reader with no feel for the scale
          * cannot tell a deduction for being short, which says nothing about safety, from one for
          * canopy, which says a great deal. Its parts are still in the table below, where they are
          * five labelled figures rather than one opinion.
          */}
        <strong>
          {c && Number.isFinite(c.score)
            ? `${c.length.toFixed(0)} m`
            : c
              ? 'not measured yet'
              : tooLong
                ? 'too long to measure'
                : failed
                  ? 'could not measure'
                  : 'measuring…'}
        </strong>
        {c && editable && (
          <button
            className="optimize"
            data-running={optimizing}
            data-offer={!optimizing && offer !== null}
            onClick={onOptimize}
            title={optimizing ? 'Stop' : optimizeHelp(offer)}
          >
            {optimizing ? 'optimising…' : offer !== null ? `optimise ${offer}×` : 'optimise'}
          </button>
        )}
        {geom && (
          <span className="sub">
            {c && Number.isFinite(c.score) ? (
              <>
                {c.exposure.toFixed(0)} m air &middot; fall depth {c.sag.toFixed(1)} m
                &middot; offlevel {c.offLevel.toFixed(1)} m (
                {(c.offLevelRatio * 100).toFixed(1)} %)
              </>
            ) : (
              `${geom.length.toFixed(0)} m`
            )}
          </span>
        )}
        <span className="headbtns">
          {keep}
          {!full && (
            <button
              className="close"
              onClick={() => onFull(true)}
              title="Fill the window: the profile at full width, and the site in three dimensions"
            >
              full view
            </button>
          )}
          {/* One way out, and it undoes one step: from the full view back to the card, and from the
              card back to the map. Two buttons side by side both saying close-ish is a choice
              nobody wants to have to read. */}
          <button
            className="close"
            disabled={!full && holding}
            title={!full && holding ? 'Finish editing first' : undefined}
            onClick={() => (full ? onFull(false) : onClose())}
          >
            close
          </button>
        </span>
      </div>

      {/*
        * The two pictures and the one control that changes both of them.
        *
        * First because it is the half of this panel that explains itself. A link arrives at one
        * line and the reader has not asked anything yet -- a photograph of the place and a section
        * through it answer "what is this" before any figure does, and the figures are waiting
        * directly beside them on a desk and directly below them on a phone.
        */}
      <div className="show">
        {full && standsAt && (
          <Terrain3D
            a={standsAt.a}
            b={standsAt.b}
            anchorA={c && !assumedEnd.a ? c.a.anchor : null}
            anchorB={c && !assumedEnd.b ? c.b.anchor : null}
            rig={rig}
            // The sag actually drawn, not the dataset's: the slider re-measures every line, and the
            // span in the picture has to be the span in the figures beside it.
            sagRatio={c ? (c.length > 0 ? c.sag / c.length : 0) : sag.pct / 100}
            others={companions}
            onOtherTapped={holding ? undefined : onCompanion}
            lineSwitches={lineSwitches}
            hoverAt={hoverAt}
            noFall={planned?.noFall ?? []}
            onMoveAnchor={editable && c ? onMoveAnchor : undefined}
          />
        )}

        {/* Only in the full view: on the card the filter panel is a click away and the room is worth
            more than a duplicate. Here there is room, and this is where the answer it changes is. */}
        {full && (
          <div className="sagbar">
            <FallDepthSlider value={sag.pct} min={sag.floor} lengthM={c?.length ?? null} onChange={onSag} />
          </div>
        )}

        <div className="chart">
          {c && profile?.length ? (
            <>
              <ProfileChart
                c={c}
                profile={profile}
                wings={wings}
                cover={cover}
                params={params}
                fetching={fetching}
                canopyKnown={canopy !== 'none'}
                box={chartBox}
                onHover={setHoverAt}
                noFall={planned?.noFall ?? []}
              />
              {/* Over the chart rather than instead of it, and only where the chart has a hole to
                  explain. Elevation is in flight for all sorts of reasons -- another line, the
                  optimiser, the map -- and a badge over a complete profile says the thing being
                  looked at is unfinished when it is not. What this adds is which kind of gap the
                  gaps are, since ground still coming and ground the survey does not have look
                  exactly alike. */}
              {fetching && unmeasured > 0 && (
                <div className="chartbusy">
                  <i className="spinner" />
                  <span>loading elevation&hellip;</span>
                </div>
              )}
            </>
          ) : (
            <div className="chartwait">
              {tooLong ? (
                <span className="chartfail">
                  <strong>No profile for this line</strong>
                  Lines over {PLANNED_MAX_SPAN / 1000} km are only drawn, not measured.
                </span>
              ) : failed ? (
                <span className="chartfail">
                  <strong>No profile for this line</strong>
                  {failed}
                  <em>
                    Elevation comes from the German state surveys. Outside Germany there is nothing
                    to fetch; inside it, this is a request that failed &mdash; the browser console
                    has the detail.
                  </em>
                </span>
              ) : (
                <>
                  <i className="spinner" />
                  <span>loading elevation&hellip;</span>
                </>
              )}
            </div>
          )}
          <div className="legend">
            <span><i style={{ background: 'var(--ground)' }} />terrain (laser scan, may be years old)</span>
            {canopy !== 'none' && (
              <span>
                <i style={{ background: 'var(--canopy)' }} />
                {canopy === 'measured' ? 'canopy (surface model)' : 'canopy (estimated, Meta/WRI)'}
              </span>
            )}
            <span><i style={{ background: 'var(--building)' }} />building, counted as ground</span>
            <span><i style={{ background: 'var(--water)' }} />water (OSM)</span>
            <span><i style={{ background: 'var(--road)' }} />road or rail crossed (OSM)</span>
            <span><i className="dashed" style={{ borderColor: 'var(--road)' }} />clearance required</span>
            <span><i style={{ background: 'var(--line)' }} />line at fall depth</span>
            <span><i style={{ background: 'var(--nofall)' }} />no-fall zone: a fall would reach the ground</span>
          </div>
        </div>
      </div>

      {/*
        * What the pictures are worth, what they measured, and what can be changed about it.
        *
        * In that order, and the caveats genuinely are first: every one of them says what the
        * figures underneath are and are not, which is a correction when it comes after them and a
        * heading when it comes before. The rig sliders are last because they are the only thing
        * here nobody arrives wanting -- they are for the second question, not the first.
        */}
      <div className="read">
        {/* Same reason as the road banner below, and a stronger one: every figure a partial line
            reports is measured over the ground that was read, so all of them are optimistic in the
            same direction. The clearance minimum is the one that matters -- it cannot see into a
            stretch it never had, and the hill that would have set it may be exactly in there. */}
        {unmeasured > 0 && (
          <div className="violations" data-tone={fetching ? 'wait' : 'bad'}>
            <b>
              {fetching
                ? 'Still measuring this line…'
                : `No elevation for ${pctUnmeasured} of this line`}
            </b>
            <div>
              {assumedEnds > 0 && (
                <>
                  {assumedEnds === 2
                    ? 'Neither anchor has ground under it yet, so the span is drawn level at the ' +
                      'average height of the terrain it crosses. '
                    : 'One anchor has no ground under it yet, so the span is drawn level with the ' +
                      'other. '}
                  <strong>Its height is a guess, not a measurement.</strong>{' '}
                </>
              )}
              {fetching
                ? 'The figures below cover the part that has arrived, so they can only improve as ' +
                  'the rest does. Clearance especially: the tightest point may be in the gap.'
                : 'Its elevation could not be loaded, or it lies outside Germany. Any figures below ' +
                  'describe the rest, which makes every one of them the best case — the tightest ' +
                  'clearance may be in the stretch nobody measured.'}
            </div>
          </div>
        )}

        {found && (
          <div className="violations" data-tone="wait">
            <b>{found.linked ? `${found.name || 'A line from a link'}, not checked` : 'Computed, not checked'}</b>
            <div>
              {found.linked
                ? 'Whoever sent the link may have planned this line, or picked one a program found in elevation data.'
                : 'A program found this line in elevation data.'}{' '}
              Whether it can be rigged, whether you may go
              there and whether the place is protected are yours to find out.
            </div>
          </div>
        )}
        {/* Same shape as the road banner and the same reason: a figure nobody measured must not read
            as a figure that came out well. */}
        {canopy === 'estimated' && (
          <div className="violations" data-tone="wait">
            <b>Canopy estimated, not measured</b>
            <div>
              No surface model for this ground can be read, so the trees come from Meta and
              WRI&rsquo;s satellite canopy map: <strong>clearance over open ground is exact, the canopy
              figures can be metres off</strong>. Buildings here are as high as OpenStreetMap says.
            </div>
          </div>
        )}
        {canopy === 'none' && (
          <div className="violations" data-tone="wait">
            <b>No surface model for this ground</b>
            <div>
              Neither a survey&rsquo;s surface model nor the canopy map could be read here. The
              terrain is real and the canopy is not: this line is measured as though the ground were bare, so{' '}
              <strong>clearance over open ground is exact and the canopy figures are empty</strong>.
              Buildings here are as high as OpenStreetMap says. Trees, walls and anything else standing are yours to check.
            </div>
          </div>
        )}
        {earthMoved && (
          <div className="violations" data-tone="wait">
            <b>The ground here has changed</b>
            <div>
              Two surveys from different years disagree by more than {MOVED_DEPTH} m under this line, as
              in a working pit or quarry. <strong>The terrain below may no longer be there</strong>:
              check on site before believing any figure.
            </div>
          </div>
        )}
        {assumedRoof && (
          <div className="violations" data-tone="wait">
            <b>Height of a building unknown</b>
            <div>
              This line crosses or stands on a building whose height is in no source.{' '}
              <strong>It is taken as {ASSUMED_HEIGHT} m high, which is a guess</strong>: check it
              yourself before believing any figure near it.
            </div>
          </div>
        )}

        {/* Said before the verdict, because it qualifies the verdict: a line can only be called clear
            of the roads under it once we know what they are. */}
        {roadState !== 'ok' && (
          <div className="violations" data-tone={roadState === 'loading' ? 'wait' : 'bad'}>
            <b>
              {roadState === 'loading'
                ? 'Checking what this line passes over…'
                : 'Roads and water did not load'}
            </b>
            <div>
              {roadState === 'loading'
                ? 'Clearance over roads and railways is not in the figures below yet.'
                : 'The OpenStreetMap data for this ground could not be fetched. Until it is, a span ' +
                  'over a road reads as a span over a field, and a span over a lake is held to the ' +
                  'three metres this search asks over ground rather than the one it asks over water. ' +
                  'Cautious in both directions, and blind in both. Moving an anchor asks again.'}
            </div>
          </div>
        )}

        <dl className="stats">
          {rows.map((r) => (
            <div key={r.label} style={{ display: 'contents' }}>
              <dt>{r.label}</dt>
              <dd className={r.neg ? 'neg' : ''}>{r.value}</dd>
            </div>
          ))}
        </dl>

        {planned && (
          planned.violations.length > 0 ? (
            <div className="violations">
              <b>
                Breaks a hard limit:
              </b>
              <ul>
                {planned.violations.map((v) => (
                  <li key={v}>{v}</li>
                ))}
              </ul>
            </div>
          ) : unmeasured === 0 && roadState === 'ok' && (
            <div className="note" style={{ margin: '8px 0 0' }}>
              Clears every hard limit this tool checks
              {planned.candidate.canopyBlockedFraction > 0
                ? `, but ${Math.max(1, Math.round(planned.candidate.canopyBlockedFraction * 100))} % of it runs through trees.`
                : '.'}
            </div>
          )
        )}
        {midspan.length > 0 && (
          <div className="note" style={{ margin: '8px 0 0' }}>
            No-fall midspan:{' '}
            {midspan.map((z) => `${(z.to - z.from).toFixed(0)} m at ${z.from.toFixed(0)} m`).join(', ')}
          </div>
        )}


        {full && c && (
          <>
            <fieldset
              className="rig"
              disabled={!editable}
              title={editable ? undefined : 'Edit the line to change its rig heights'}
              onPointerDown={() => setDragging(true)}
              onKeyDown={() => setDragging(true)}
            >
              {(['a', 'b'] as const).map((which) => {
                const here = rigAt(which)
                const measured = Number.isFinite(here)
                const stands = standingAt(which)
                const ceiling = Math.max(rigTop[which], measured ? here : 0)
                const words = rigWords(here, stands, params)
                return (
                  <div className="rigend" key={which}>
                  <Slider
                    key={which}
                    label={`Rig ${which.toUpperCase()}`}
                    value={measured ? here : 0}
                    min={0}
                    max={ceiling}
                    bands={rigBands(stands, params, ceiling)}
                    step={0.1}
                    unit={measured ? ' m' : ''}
                    format={() => (measured ? here.toFixed(1) : DASH)}
                    derived={rig === null}
                    onChange={(v) => setEnd(which, v)}
                  />
                    {/*
                      * The named heights, and a box for the ones that are not.
                      *
                      * Planning happens in these terms -- on the ground, on a frame, up the trunk, at
                      * the top -- far more often than at some particular number of metres, and a
                      * button is one action where finding a value on a track is several. What is
                      * offered depends on what is there: no frame on a roof, no trunk in a field.
                      *
                      * The box is what makes the control unbounded in practice. A crane is fifty
                      * metres and dragging to fifty on a track that ends at thirty is a fight, where
                      * typing it is two keystrokes -- and the scale then grows to include it.
                      */}
                    <div className="rigpresets">
                      {rigPresets(which, stands, params, levelWith(which)).map((preset) => (
                        <button
                          key={preset.label}
                          title={preset.title}
                          data-on={Math.abs(preset.to - here) < 0.05 || undefined}
                          onClick={() => setEnd(which, Math.round(preset.to * 10) / 10)}
                        >
                          {preset.label}
                        </button>
                      ))}
                      <input
                        type="number"
                        min={0}
                        // Half a metre a click. The arrows are for reaching a very different height
                        // -- a mast, a crane -- and a tenth of a metre a click is a hundred clicks to
                        // do it. Typing an off-step figure still works; nothing here submits a form.
                        step={0.5}
                        aria-label={`Rig height ${which.toUpperCase()} in metres`}
                        value={measured ? Math.round(here * 10) / 10 : ''}
                        onChange={(e) => {
                          const v = Number(e.target.value)
                          if (e.target.value !== '' && Number.isFinite(v) && v >= 0) setEnd(which, v)
                        }}
                      />
                    </div>
                    {/* Attached to its own slider rather than collected below both, so on a phone --
                        where the two stack -- the sentence stays with the thumb it is about. Only the
                        ends that need one get one: a rig inside the A-frame is the ordinary case. */}
                    {words && (
                      <div className="note" data-means={rigMeans(here, stands, params)}>
                        {words}
                      </div>
                    )}
                  </div>
                )
              })}
              <button
                className="rigauto"
                disabled={rig === null}
                onClick={() => onRig(null)}
                title="Rig as level and as high as the ground allows, like the search does"
              >
                auto
              </button>
            </fieldset>
            {rig === null && (
              <div className="note" style={{ margin: '4px 0 0' }}>
                Rigged as level as the ground allows, then as high &mdash; the same choice the search
                makes, so both heights follow the terrain as you drag an anchor. Move a slider to set
                them yourself.
              </div>
            )}
          </>
        )}

        {ends && (
          <div className="anchors">
            {/* With the rest of the editing, in the row that names the two ends. Which end is A
                decides how this whole panel is laid out, and on a found line it was settled by
                whichever anchor the search reached first -- so it is worth being able to say
                otherwise. */}
            {full && editable && (
              <button className="flip" onClick={onFlip} title="Swap which end is A">
                &#8646; flip A/B
              </button>
            )}
            A{' '}
            <a href={`geo:${ends.a.lat},${ends.a.lon}`}>
              {ends.a.lat.toFixed(6)}, {ends.a.lon.toFixed(6)}
            </a>
            {'  —  B '}
            <a href={`geo:${ends.b.lat},${ends.b.lon}`}>
              {ends.b.lat.toFixed(6)}, {ends.b.lon.toFixed(6)}
            </a>
          </div>
        )}
      </div>
      </div>
    </div>
  )
}
