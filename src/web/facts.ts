import { requiredOver } from '../shared/roads.js'
import { groundedShare, type PlannedLine } from '../shared/plan.js'
import type { Stretch } from '../shared/scoring.js'
import type { Params, RoadTier } from '../shared/types.js'
import { decimal, fixed, t } from './i18n.js'
import { COVER_BUILDING, COVER_WATER, type Cover } from './landcover.js'

export const DASH = '—'

/** One measured thing about a line. A flag marks a likely problem; what it means is the reader's call. */
export interface Fact {
  label: string
  value: string
  detail: string
  /** The colour the profile draws the same thing in. The line's own is too close to the red of a flag. */
  tone: 'plain' | 'air' | 'ground' | 'canopy' | 'nofall' | 'road' | 'water' | 'building'
  flagged: false | 'warn' | 'bad'
}

/** Share of the span in the trees up to which it is only a warning: a few crowns can be avoided or pruned. */
const TREES_BAD = 0.3
/** The same for the height difference, as a share of the span. */
const STEEP_BAD = 0.06

const roadNames = (): Record<RoadTier, string> => ({
  path: t('a path', 'einem Weg'),
  cycle: t('a cycle path', 'einem Radweg'),
  street: t('a street', 'einer Nebenstraße'),
  road: t('a road', 'einer Straße'),
  highway: t('a major road or railway', 'einer Hauptstraße oder Bahnstrecke'),
})

/** Rounded down, so that what is just under a limit never reads as the limit itself. */
const down = (v: number) => fixed(Math.floor(v * 10) / 10, 1)
/** NaN is a figure nobody measured, which must not read as one that came out well. */
const metres = (v: number, format = down) => (Number.isFinite(v) ? `${format(v)} m` : DASH)
const oneDecimal = (v: number) => fixed(v, 1)
/** To the whole metre or per cent, but never down to a zero that says "none". */
const some = (v: number) => Math.max(1, Math.round(v)).toFixed(0)

function noFallText(zones: Stretch[], length: number): string {
  if (zones.length === 0) return t('nowhere on this line', 'nirgends auf dieser Line')
  return zones
    .map((z) => {
      const atA = z.from < 0.5
      const atB = z.to > length - 0.5
      if (atA && atB) return t('the whole line', 'die ganze Line')
      const where = atA ? t('at A', 'bei A') : atB ? t('at B', 'bei B') : t(`from ${z.from.toFixed(0)} m`, `ab ${z.from.toFixed(0)} m`)
      return `${some(z.to - z.from)} m ${where}`
    })
    .join(', ')
}

export function lineFacts(
  line: PlannedLine,
  cover: Cover | null,
  p: Params,
  /** What is missing: some of the ground along the span, or the ground under an anchor. */
  missing: { ground: boolean; anchor: boolean },
): Fact[] {
  const { candidate: c, metrics: m, noFall, walk } = line
  const short = m.clearanceMargin < 0
  const blocked = m.canopyBlockedFraction
  const crossings = c.crossings ?? []
  const crossed = crossings[m.worstCrossing]
  const steep = c.offLevelRatio > p.maxOffLevelRatio

  const over = (kind: number) => {
    const stations = cover ? cover.kind.reduce((n, k) => n + Number(k === kind), 0) : 0
    return cover ? (stations / cover.kind.length) * c.length : 0
  }
  const coverFact = (label: string, kind: number, detail: string, tone: Fact['tone']): Fact[] =>
    over(kind) > 0 ? [{ label, value: `${some(over(kind))} m`, detail, tone, flagged: false }] : []

  return [
    {
      label: t('Max air', 'Max. Luft'),
      value: metres(c.exposure, oneDecimal),
      detail: t('highest point over ground', 'höchster Punkt über dem Boden'),
      tone: 'air',
      flagged: false,
    },
    {
      label: t('Lowest clearance', 'Kleinster Abstand'),
      value: metres(m.clearanceMin),
      detail: short
        ? t(
            `${metres(m.clearanceMarginNeeded + m.clearanceMargin)} at ${m.clearanceMarginAt.toFixed(0)} m, search asks ` +
              `${m.clearanceMarginNeeded} m over ${m.clearanceMarginNeeded === p.waterClearance ? 'water' : 'ground'}`,
            `${metres(m.clearanceMarginNeeded + m.clearanceMargin)} bei ${m.clearanceMarginAt.toFixed(0)} m, die Suche verlangt ` +
              `${decimal(m.clearanceMarginNeeded)} m über ${m.clearanceMarginNeeded === p.waterClearance ? 'Wasser' : 'Boden'}`,
          )
        : t('outside the no-fall zones', 'außerhalb der No-Fall-Zonen'),
      tone: 'ground',
      flagged: short && 'bad',
    },
    {
      label: t('Fall depth', 'Falltiefe'),
      value: metres(c.sag, oneDecimal),
      detail: `${fixed((c.sag / c.length) * 100, 1)} % ${t('of the span', 'der Länge')}`,
      tone: 'plain',
      flagged: false,
    },
    {
      label: t('No-fall zones', 'No-Fall-Zonen'),
      value: missing.ground ? DASH : `${(c.length - walk).toFixed(0)} m`,
      detail: missing.ground ? t('not measured', 'nicht gemessen') : noFallText(noFall, c.length),
      tone: 'nofall',
      flagged: !missing.ground && groundedShare(line) > 0 && 'bad',
    },
    {
      label: t('Through trees', 'Durch Bäume'),
      value: Number.isNaN(blocked) ? DASH : `${blocked > 0 ? some(blocked * 100) : 0} %`,
      detail: Number.isNaN(blocked)
        ? t('not measured', 'nicht gemessen')
        : blocked > 0
          ? t(
              `up to ${fixed(-m.canopyClearanceMin, 1)} m below the treetops`,
              `bis zu ${fixed(-m.canopyClearanceMin, 1)} m unter den Baumspitzen`,
            )
          : t('line stays above them', 'die Line bleibt darüber'),
      tone: 'canopy',
      flagged: blocked > 0 && (blocked > TREES_BAD ? 'bad' : 'warn'),
    },
    {
      label: t('Height difference', 'Höhenunterschied'),
      value: missing.anchor ? DASH : metres(c.offLevel, oneDecimal),
      detail: missing.anchor
        ? t('not measured', 'nicht gemessen')
        : t(
            `${fixed(c.offLevelRatio * 100, 1)} % of the span${steep ? `, search allows ${p.maxOffLevelRatio * 100} %` : ''}`,
            `${fixed(c.offLevelRatio * 100, 1)} % der Länge${steep ? `, die Suche erlaubt ${decimal(p.maxOffLevelRatio * 100)}\u00a0%` : ''}`,
          ),
      tone: 'plain',
      flagged: steep && !missing.anchor && (c.offLevelRatio > STEEP_BAD ? 'bad' : 'warn'),
    },
    ...(crossed
      ? [{
          label: `${crossed.offset > 0 ? t('Beside', 'Neben') : t('Over', 'Über')} ${roadNames()[crossed.tier]}`,
          value: metres(m.worstClearance),
          detail:
            t(`at ${crossed.d.toFixed(0)} m`, `bei ${crossed.d.toFixed(0)} m`) +
            (m.crossingDeficit > 0
              ? t(`, search asks ${requiredOver(crossed, p)} m`, `, die Suche verlangt ${decimal(requiredOver(crossed, p))} m`)
              : '') +
            (crossings.length > 1
              ? t(`, ${crossings.length - 1} more crossed`, `, ${crossings.length - 1} weitere gequert`)
              : ''),
          tone: 'road' as const,
          flagged: m.crossingDeficit > 0 && ('bad' as const),
        }]
      : []),
    ...coverFact(t('Over water', 'Über Wasser'), COVER_WATER, t('from OpenStreetMap', 'laut OpenStreetMap'), 'water'),
    ...coverFact(t('Over buildings', 'Über Gebäuden'), COVER_BUILDING, t('roofs count as ground', 'Dächer zählen als Boden'), 'building'),
  ]
}
