import { type CSSProperties, type ReactNode, useEffect, useRef, useState } from 'react'
import { DEV_MODE } from './devMode.js'
import type { Candidate, Params, ProfileSample } from '../shared/types.js'
import { DASH, lineFacts } from './facts.js'
import type { PlannedLine, RigHeights } from '../shared/plan.js'
import { TRUNK_FRACTION, rigMeans, rigRange, type Standing } from '../shared/anchoring.js'
import type { Cover } from './landcover.js'
import { MOVED_DEPTH, type Canopy } from './terrain.js'
import { ASSUMED_HEIGHT } from './footprints.js'
import { decimal, fixed, t } from './i18n.js'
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
import { spotSize } from './spotLists.js'
import { spotTitle, type Spot } from './spots.js'
import { useMedia } from './useMedia.js'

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
  const h = fixed(height, 1)
  const canopy = s.canopy.toFixed(0)
  switch (rigMeans(height, s, p)) {
    case 'edge':
      return null
    case 'aFrame':
      return null
    case 'trunk':
      return t(
        `${h} m up — inside the lower half of a ${canopy} m canopy, so a trunk to climb`,
        `${h} m hoch – in der unteren Hälfte von ${canopy} m hohen Bäumen, also am Stamm`,
      )
    case 'crown':
      return t(
        `${h} m up — the thin top of a ${canopy} m canopy, where a trunk may not hold`,
        `${h} m hoch – im dünnen oberen Teil von ${canopy} m hohen Bäumen, wo ein Stamm vielleicht nicht hält`,
      )
    default:
      return s.onRoof
        ? t(
            `${h} m above the roof — something you would build up there`,
            `${h} m über dem Dach – dafür müsste dort etwas aufgebaut werden`,
          )
        : s.canopy > 0
          ? t(
              `${h} m up — above the ${canopy} m standing here, so a mast rather than a tree`,
              `${h} m hoch – über den ${canopy} m, die hier stehen, also eher ein Mast als ein Baum`,
            )
          : t(
              `${h} m up with nothing standing here — a mast, scaffold or crane`,
              `${h} m hoch, und hier steht nichts – ein Mast, Gerüst oder Kran`,
            )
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
    {
      label: s.onRoof ? t('roof', 'Dach') : t('ground', 'Boden'),
      to: 0,
      title: t('Rigged off what it stands on', 'Direkt am Untergrund geriggt'),
    },
  ]
  if (free > 0) {
    out.push({
      label: t('frame', 'A-Frame'),
      to: free,
      title: t(`${free} m — the tallest A-frame worth carrying in`, `${decimal(free)} m – der höchste A-Frame, den man noch hinträgt`),
    })
  }
  // A canopy barely taller than the frame has no climb in it worth naming.
  if (s.canopy > free + 2) {
    const trunk = TRUNK_FRACTION * s.canopy
    const canopy = s.canopy.toFixed(0)
    out.push({
      label: t('trunk', 'Stamm'),
      to: trunk,
      title: t(`${fixed(trunk, 1)} m — half of a ${canopy} m canopy`, `${fixed(trunk, 1)} m – die halbe Höhe der ${canopy} m hohen Bäume`),
    })
    out.push({
      label: t('top', 'Spitze'),
      to: s.canopy,
      title: t(`${canopy} m — the top of the canopy here`, `${canopy} m – die Spitze der Bäume hier`),
    })
  }
  if (level !== null) {
    out.push({
      label: t('level', 'gleich hoch'),
      to: level,
      title: t(
        `${fixed(level, 1)} m — puts this anchor level with ${which === 'a' ? 'B' : 'A'}`,
        `${fixed(level, 1)} m – bringt diesen Anker auf die Höhe von ${which === 'a' ? 'B' : 'A'}`,
      ),
    })
  }
  return out
}

function optimizeHelp(offer: number | null): string {
  const reach = offer ?? 1
  const spacing = PLANNED_REFINE_START * reach
  const lines = t([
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
    `The lattice starts at ${fixed(spacing, 1)} m and halves whenever the scan stalls, down to ` +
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
  ], [
    'Verschiebt beide Anker abwechselnd Schritt für Schritt zu einem besseren Score.',
    '',
    `Jeder Schritt prüft ${NEIGHBOURHOOD.length} Positionen um Anker A – ein sechseckiges Stück eines ` +
      `Dreiecksgitters, ${PLANNED_REFINE_RINGS} Ringe weit – und setzt ihn auf die beste, falls eine besser ` +
      'ist als die jetzige. Dann dasselbe für B, gegen die neue Position von A. Das sind ' +
      `${NEIGHBOURHOOD.length * 2} mögliche Lines pro Schritt und nicht das Quadrat davon: Die Enden werden ` +
      'getrennt geprüft, eine Verschiebung, die nur mit beiden Enden zusammen hilft, bleibt also unentdeckt.',
    '',
    'Weil eine Fläche und nicht nur ein Kreis von Richtungen geprüft wird, ergibt sich mit jedem Schritt ' +
      'auch, wie weit er geht: weit, wo das Gelände es lohnt, und kürzer kurz vor dem Ziel.',
    '',
    `Das Gitter beginnt mit ${fixed(spacing, 1)} m Abstand und halbiert ihn, sobald nichts Besseres mehr kommt, ` +
      `bis hinunter zu ${PLANNED_REFINE_FINEST * 100} cm. So kommt ein Lauf schnell an und endet trotzdem in ` +
      'voller Auflösung, egal wie grob er begonnen hat. Jeder Abstand läuft, bis er nichts mehr findet, und ' +
      'wird nie wieder größer.',
    '',
    'Zentimeter, weil die Höhen ein 1-m-Raster sind, das interpoliert wird: Außer in der Mitte einer Zelle ' +
      'ist die Höhe unter der Line zwischen vier Messungen geschätzt. Dieses Gitter ist fein genug, um auf den ' +
      'Messungen zu stehen.',
    '',
    'Schluss ist, wenn auch das feinste Gitter alles schlechter macht oder beide Anker ' +
      `${PLANNED_REFINE_RADIUS * reach} m von dort entfernt sind, wo du sie gesetzt hast.`,
    '',
    'Der Score zählt hier auch verletzte Mindestabstände. Eine Line, die durch Gelände oder ein Gebäude läuft, ' +
      'wird also erst dort herausgeholt, bevor etwas verfeinert wird.',
    '',
    'Gefunden wird der Gipfel des Hügels, auf dem du stehst, nicht der höchste Hügel.',
    '',
    'Die Funken auf der Karte sind die gemessenen Positionen. So siehst du, wie weit jeder Lauf gekommen ist.',
  ])
  if (offer !== null) {
    lines.push(
      '',
      t(
        `Now offering ${offer}× reach. Click again while this lasts to double it — the same ` +
          `${NEIGHBOURHOOD.length} points spread over ${offer}× the ground, so a wider search but ` +
          'one that can miss something narrow between them on the way.',
        `Jetzt mit ${offer}-facher Reichweite. Klick noch einmal, solange das hier steht, um sie zu verdoppeln – ` +
          `dieselben ${NEIGHBOURHOOD.length} Punkte über ${offer}-mal so viel Gelände, also eine weitere Suche, ` +
          'die unterwegs aber etwas Schmales zwischen ihnen verpassen kann.',
      ),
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
  /** The spot shown as a whole, in the full view with no line open. */
  whole: Spot | null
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
  /** The anchor the 3D view looks at. */
  picked: 'a' | 'b' | null
  onPick: (end: 'a' | 'b' | null) => void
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
  /** What the 3D view shows beside this line, switched for the map as well, except the found lines beside a public one. */
  lineSwitches: ReactNode
}

const noProfile = () => t('No profile for this line', 'Kein Profil für diese Line')

/** Something that limits what the figures are worth: one line, and the reason on a click. */
function Caveat({ title, children }: { title: string; children: ReactNode }) {
  return (
    <details className="caveat">
      <summary>{title}</summary>
      {children}
    </details>
  )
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
  found, canopy, assumedRoof, earthMoved, sag, onSag, whole, full, onFull, onMoveAnchor, optimizing, offer, onOptimize,
  rig, onRig, onFlip, picked, onPick, onClose, keep, editable, holding, companions, onCompanion, lineSwitches,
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
  const facts = planned
    ? lineFacts(planned, cover, params, { ground: unmeasured > 0, anchor: assumedEnds > 0 })
    : []

  return (
    <div
      className="details"
      data-full={full || undefined}
      data-spot={!!whole || undefined}
      data-editing={editable || undefined}
      data-sizing={sizing ?? undefined}
      onAnimationEnd={() => setSizing(null)}
      style={widthVar}
    >
      <div
        className="grip"
        role="separator"
        aria-label={t('Resize panel', 'Fensterbreite ändern')}
        title={t('Drag to widen — double-click to reset', 'Ziehen zum Verbreitern – Doppelklick setzt zurück')}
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
          * canopy, which says a great deal.
          */}
        <strong>
          {whole ? spotTitle(whole) : c && Number.isFinite(c.score)
            ? `${c.length.toFixed(0)} m`
            : c
              ? t('not measured yet', 'noch nicht gemessen')
              : tooLong
                ? t('too long to measure', 'zu lang zum Messen')
                : failed
                  ? t('could not measure', 'Messen nicht möglich')
                  : t('measuring…', 'wird gemessen …')}
        </strong>
        {c && editable && (
          <button
            className="optimize"
            data-running={optimizing}
            data-offer={!optimizing && offer !== null}
            onClick={onOptimize}
            title={optimizing ? t('Stop', 'Anhalten') : optimizeHelp(offer)}
          >
            {optimizing ? t('optimising…', 'optimiert …') : `${t('optimise', 'optimieren')}${offer !== null ? ` ${offer}×` : ''}`}
          </button>
        )}
        {whole && <span className="sub">{spotSize(whole)}</span>}
        {geom && (
          <span className="sub">
            {c && Number.isFinite(c.score) ? found?.linked && found.name : `${geom.length.toFixed(0)} m`}
          </span>
        )}
        <span className="headbtns">
          {keep}
          {!full && (
            <button
              className="close"
              onClick={() => onFull(true)}
              title={t(
                'Fill the window: the profile at full width, and the site in three dimensions',
                'Ganzes Fenster: das Profil in voller Breite und das Gelände in 3D',
              )}
            >
              {t('full view', 'Vollbild')}
            </button>
          )}
          {/* One way out, and it undoes one step: from the full view back to the card, and from the
              card back to the map. Two buttons side by side both saying close-ish is a choice
              nobody wants to have to read. */}
          <button
            className="close"
            disabled={!full && holding}
            title={!full && holding ? t('Finish editing first', 'Erst das Bearbeiten beenden') : undefined}
            onClick={() => (full ? onFull(false) : onClose())}
          >
            {t('close', 'schließen')}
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
        {full && (standsAt || whole) && (
          <Terrain3D
            ends={standsAt}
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
            picked={picked}
            setPicked={onPick}
            noFall={planned?.noFall ?? []}
            onMoveAnchor={editable && c ? onMoveAnchor : undefined}
          />
        )}

        {/* Only in the full view: on the card the filter panel is a click away and the room is worth
            more than a duplicate. Here there is room, and this is where the answer it changes is. */}
        {full && !whole && (
          <div className="sagbar">
            <FallDepthSlider value={sag.pct} min={sag.floor} lengthM={c?.length ?? null} onChange={onSag} />
          </div>
        )}

        {!whole && (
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
                    <span>{t('loading elevation…', 'Höhen werden geladen …')}</span>
                  </div>
                )}
              </>
            ) : (
              <div className="chartwait">
                {tooLong ? (
                  <span className="chartfail">
                    <strong>{noProfile()}</strong>
                    {t(
                      `Lines over ${PLANNED_MAX_SPAN / 1000} km are only drawn, not measured.`,
                      `Lines über ${decimal(PLANNED_MAX_SPAN / 1000)} km werden nur gezeichnet, nicht gemessen.`,
                    )}
                  </span>
                ) : failed ? (
                  <span className="chartfail">
                    <strong>{noProfile()}</strong>
                    {failed}
                    <em>
                      {t(
                        'Elevation comes from the German state surveys. Outside Germany there is nothing ' +
                          'to fetch; inside it, this is a request that failed — the browser console ' +
                          'has the detail.',
                        'Die Höhen kommen von den deutschen Landesvermessungsämtern. Außerhalb Deutschlands gibt es ' +
                          'keine; innerhalb ist eine Anfrage fehlgeschlagen – Genaueres steht in der Browser-Konsole.',
                      )}
                    </em>
                  </span>
                ) : (
                  <>
                    <i className="spinner" />
                    <span>{t('loading elevation…', 'Höhen werden geladen …')}</span>
                  </>
                )}
              </div>
            )}
            {/* The tiles below carry the colours of everything else drawn here. */}
            <div className="legend">
              <span><i className="dashed" style={{ borderColor: 'var(--road)' }} />{t('clearance the search asks for', 'Abstand, den die Suche verlangt')}</span>
            </div>
          </div>
        )}
      </div>

      {/*
        * What was measured, what can be changed about it, and what the figures are worth.
        *
        * Facts only: nothing here says whether the line is a good one. A flag marks a figure that is
        * likely a problem, with the reason beside it, and the reader decides.
        */}
      {!whole && (
        <div className="read">
          {/* The one caveat that comes before the figures: every figure a partial line
              reports is measured over the ground that was read, so all of them are optimistic in the
              same direction. The clearance minimum is the one that matters -- it cannot see into a
              stretch it never had, and the hill that would have set it may be exactly in there. */}
          {unmeasured > 0 && (
            <div className="incomplete" data-tone={fetching ? 'wait' : 'bad'}>
              <b>
                {fetching
                  ? t('Still measuring this line…', 'Diese Line wird noch gemessen …')
                  : t(`No elevation for ${pctUnmeasured} of this line`, `Keine Höhen für ${pctUnmeasured} dieser Line`)}
              </b>
              <div>
                {assumedEnds > 0 && (
                  <>
                    {assumedEnds === 2
                      ? t(
                          'Neither anchor has ground under it yet, so the span is drawn level at the ' +
                            'average height of the terrain it crosses. ',
                          'Unter beiden Ankern fehlt noch der Boden, deshalb ist die Line waagerecht auf der ' +
                            'mittleren Höhe des Geländes gezeichnet. ',
                        )
                      : t(
                          'One anchor has no ground under it yet, so the span is drawn level with the ' +
                            'other. ',
                          'Unter einem Anker fehlt noch der Boden, deshalb ist die Line waagerecht auf der Höhe ' +
                            'des anderen gezeichnet. ',
                        )}
                    <strong>{t('Its height is a guess, not a measurement.', 'Ihre Höhe ist geraten, nicht gemessen.')}</strong>{' '}
                  </>
                )}
                {fetching
                  ? t(
                      'The figures below cover the part that has arrived, so they can only improve as ' +
                        'the rest does. Clearance especially: the tightest point may be in the gap.',
                      'Die Zahlen unten gelten für den Teil, der schon da ist, und werden mit dem Rest genauer. ' +
                        'Vor allem beim Abstand: Die engste Stelle kann in der Lücke liegen.',
                    )
                  : t(
                      'Its elevation could not be loaded, or it lies outside Germany. Any figures below ' +
                        'describe the rest, which makes every one of them the best case — the tightest ' +
                        'clearance may be in the stretch nobody measured.',
                      'Die Höhen ließen sich nicht laden, oder die Stelle liegt außerhalb Deutschlands. Die Zahlen ' +
                        'unten beschreiben den Rest und sind damit der günstigste Fall – der kleinste Abstand ' +
                        'kann in dem Stück liegen, das niemand gemessen hat.',
                    )}
              </div>
            </div>
          )}

          <ul className="facts">
            {facts.map((f) => (
              <li key={f.label} data-tone={f.tone} data-flagged={f.flagged || undefined}>
                <span>{f.label}</span>
                <b>{f.value}</b>
                <small>{f.detail}</small>
              </li>
            ))}
            {ends && (['a', 'b'] as const).map((which) => {
              const { lat, lon } = ends[which]
              const rigged = rigAt(which)
              const ground = c?.[which].ground ?? NaN
              return (
                <li key={which} data-tone="plain">
                  <span>{t('Rig height', 'Rigghöhe')} {which.toUpperCase()}</span>
                  <b>{Number.isFinite(rigged) ? `${fixed(rigged, 1)} m` : DASH}</b>
                  <small>
                    {Number.isFinite(ground) && `${onRoof?.[which] ? t('on a roof at', 'auf einem Dach auf') : t('ground at', 'Boden auf')} ${fixed(ground, 1)} m, `}
                    <a href={`geo:${lat},${lon}`}>{lat.toFixed(6)}, {lon.toFixed(6)}</a>
                  </small>
                </li>
              )
            })}
          </ul>
          {/* What the score is made of, for tuning it. */}
          {DEV_MODE && c && (
            <div className="note" style={{ margin: 0 }}>
              Score exp / len / canopy / clear / level:{' '}
              {[c.scoreParts.exposure, c.scoreParts.length, c.scoreParts.canopy, c.scoreParts.margin, c.scoreParts.level]
                .map((v) => (Number.isNaN(v) ? DASH : (v * 100).toFixed(0)))
                .join('/')}
            </div>
          )}

          {full && c && editable && (
            <>
              <fieldset
                className="rig"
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
                      label={`${t('Rig', 'Rigg')} ${which.toUpperCase()}`}
                      value={measured ? here : 0}
                      min={0}
                      max={ceiling}
                      bands={rigBands(stands, params, ceiling)}
                      step={0.1}
                      unit={measured ? ' m' : ''}
                      format={() => (measured ? fixed(here, 1) : DASH)}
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
                          aria-label={t(`Rig height ${which.toUpperCase()} in metres`, `Rigghöhe ${which.toUpperCase()} in Metern`)}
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
                  title={t(
                    'Rig as level and as high as the ground allows, like the search does',
                    'So waagerecht und so hoch riggen, wie der Boden es zulässt, wie bei der Suche',
                  )}
                >
                  auto
                </button>
                {/* With the rest of the editing. Which end is A decides how this whole panel is laid out,
                    and on a found line it was settled by whichever anchor the search reached first --
                    so it is worth being able to say otherwise. */}
                <button className="rigauto" onClick={onFlip} title={t('Swap which end is A', 'Tauschen, welches Ende A ist')}>
                  &#8646; {t('flip A/B', 'A/B tauschen')}
                </button>
              </fieldset>
              {rig === null && (
                <div className="note" style={{ margin: '4px 0 0' }}>
                  {t(
                    'Rigged as level as the ground allows, then as high — the same choice the search ' +
                      'makes, so both heights follow the terrain as you drag an anchor. Move a slider to set ' +
                      'them yourself.',
                    'Erst so waagerecht geriggt, wie der Boden es zulässt, dann so hoch wie möglich – wie bei der ' +
                      'Suche. Beide Höhen folgen also dem Gelände, wenn du einen Anker ziehst. Beweg einen Regler, ' +
                      'um sie selbst zu setzen.',
                  )}
                </div>
              )}
            </>
          )}

          {/* What the figures above are worth, one line each until asked. */}
          {canopy === 'estimated' && (
            <Caveat title={t('Tree heights are estimated', 'Baumhöhen sind geschätzt')}>
              {t(
                <>
                  No surface model for this ground can be read, so the trees come from Meta and
                  WRI&rsquo;s satellite canopy map: <strong>clearance over open ground is exact, the tree
                  figures can be metres off</strong>. Buildings here are as high as OpenStreetMap says.
                </>,
                <>
                  Für dieses Gelände ist kein Oberflächenmodell lesbar, deshalb kommen die Bäume aus der
                  Satellitenkarte von Meta und WRI: <strong>Der Abstand über freiem Boden ist genau, die
                  Zahlen zu Bäumen können um Meter danebenliegen</strong>. Gebäudehöhen kommen hier aus OpenStreetMap.
                </>,
              )}
            </Caveat>
          )}
          {canopy === 'none' && (
            <Caveat title={t('No tree heights for this ground', 'Keine Baumhöhen für dieses Gelände')}>
              {t(
                <>
                  Neither a survey&rsquo;s surface model nor the canopy map could be read here, so this line
                  is measured as though the ground were bare:{' '}
                  <strong>clearance over open ground is exact and the tree figures are empty</strong>.
                  Buildings here are as high as OpenStreetMap says. Trees, walls and anything else standing are yours to check.
                </>,
                <>
                  Hier ließ sich weder ein Oberflächenmodell noch die Baumkarte lesen, deshalb ist diese Line
                  gemessen, als wäre der Boden kahl:{' '}
                  <strong>Der Abstand über freiem Boden ist genau, die Zahlen zu Bäumen sind leer</strong>.
                  Gebäudehöhen kommen hier aus OpenStreetMap. Bäume, Mauern und alles andere, was dort steht, musst du selbst prüfen.
                </>,
              )}
            </Caveat>
          )}
          {earthMoved && (
            <Caveat title={t('Ground changed between two surveys', 'Gelände zwischen zwei Vermessungen verändert')}>
              {t(
                <>
                  Two surveys from different years disagree by more than {MOVED_DEPTH} m under this line, as
                  in a working pit or quarry. <strong>The terrain shown may no longer be there</strong>:
                  check on site before believing any figure.
                </>,
                <>
                  Zwei Vermessungen aus verschiedenen Jahren weichen unter dieser Line um mehr als {decimal(MOVED_DEPTH)} m
                  voneinander ab, wie in einem Tagebau oder Steinbruch, in dem gearbeitet wird. <strong>Das gezeigte
                  Gelände gibt es vielleicht nicht mehr</strong>: Prüf es vor Ort, bevor du einer Zahl glaubst.
                </>,
              )}
            </Caveat>
          )}
          {assumedRoof && (
            <Caveat title={t('Height of a building unknown', 'Höhe eines Gebäudes unbekannt')}>
              {t(
                <>
                  This line crosses or stands on a building whose height is in no source.{' '}
                  <strong>It is taken as {ASSUMED_HEIGHT} m high, which is a guess</strong>: check it
                  yourself before believing any figure near it.
                </>,
                <>
                  Diese Line quert ein Gebäude oder steht auf einem, dessen Höhe in keiner Quelle steht.{' '}
                  <strong>Angenommen sind {decimal(ASSUMED_HEIGHT)} m, das ist geraten</strong>: Prüf es selbst,
                  bevor du einer Zahl in seiner Nähe glaubst.
                </>,
              )}
            </Caveat>
          )}
          {roadState === 'loading' && (
            <Caveat title={t('Still checking for roads and water', 'Straßen und Wasser werden noch gesucht')}>
              {t(
                'Roads, railways and water under this line are not in the figures yet.',
                'Straßen, Bahnstrecken und Wasser unter dieser Line sind in den Zahlen noch nicht enthalten.',
              )}
            </Caveat>
          )}
          {roadState === 'failed' && (
            <Caveat title={t('Roads and water did not load', 'Straßen und Wasser nicht geladen')}>
              {t(
                'The OpenStreetMap data for this ground could not be fetched. Until it is, a span ' +
                  'over a road reads as a span over a field, and a span over a lake is held to the ' +
                  'three metres this search asks over ground rather than the one it asks over water. ' +
                  'Moving an anchor asks again.',
                'Die OpenStreetMap-Daten für dieses Gelände ließen sich nicht laden. Bis dahin zählt eine Line über ' +
                  'eine Straße wie eine über ein Feld, und über einem See gelten die drei Meter, die die Suche ' +
                  'über Boden verlangt, statt des einen über Wasser. Wenn du einen Anker bewegst, wird noch ' +
                  'einmal gefragt.',
              )}
            </Caveat>
          )}
          <div className="note unchecked">
            {t(
              'From elevation data, which may be years old. Access, protection and anchors are not checked.',
              'Aus Höhendaten, die Jahre alt sein können. Zugang, Schutzgebiete und Anker sind nicht geprüft.',
            )}
          </div>
        </div>
      )}
      </div>
    </div>
  )
}
