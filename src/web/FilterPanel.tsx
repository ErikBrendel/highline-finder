import type { ReactNode } from 'react'
import type { LinesIndex } from '../shared/foundLines.js'
import { DEFAULT_PARAMS as params } from '../pipeline/params.js'
import { FallDepthSlider } from './FallDepth.js'
import { decimal, fixed, t } from './i18n.js'
import type { ActiveFilter } from './LayerSwitch.js'
import { SAG_MIN_PCT } from './planPoints.js'
import { RangeSlider, Slider } from './Slider.js'
import { FILTER_DEFAULTS, movedFilters, type Filters } from './urlState.js'

type OnFilter = (to: Partial<Filters>) => void

/** What is narrowing the map further than it is by default. */
export function activeIn(filters: Filters, onFilter: OnFilter, onSag: (pct: number) => void): ActiveFilter[] {
  const moved = movedFilters(filters)
  return ([
    ['minLength', (v) => `≥ ${v} m ${t('long', 'lang')}`],
    ['maxLength', (v) => `≤ ${v} m ${t('long', 'lang')}`],
    ['minExposure', (v) => `≥ ${v} m ${t('air', 'Luft')}`],
    ['maxCanopy', (v) => `≤ ${v} % ${t('blocked', 'in Bäumen')}`],
    ['maxOffLevel', (v) => `≤ ${decimal(v)} % ${t('offlevel', 'Offlevel')}`],
    ['minSag', (v) => `${t('fall depth', 'Falltiefe')} ${decimal(v)} %`],
    ['protectedToo', () => t('protected areas too', 'auch Schutzgebiete')],
  ] satisfies [keyof typeof FILTER_DEFAULTS, (v: number) => string][]).flatMap(([field, label]) => {
    const v = moved[field]
    if (v === undefined) return []
    const byDefault = FILTER_DEFAULTS[field]
    return [{ label: label(v), clear: () => (field === 'minSag' ? onSag(byDefault) : onFilter({ [field]: byDefault })) }]
  })
}

interface Props {
  filters: Filters
  onFilter: OnFilter
  /** Apart from the others, because an open found line hangs as deep as its filter says. */
  onSag: (pct: number) => void
  active: ActiveFilter[]
  /** How far the published lines reach. */
  ranges: LinesIndex['ranges']
  children: ReactNode
}

/** The sliders that choose which potential lines are shown. */
export function FilterPanel({ filters, onFilter, onSag, active, ranges, children }: Props) {
  /** Where each slider's track ends. */
  const bounds = {
    sagFloor: params.sagRatio * 100,
    minLen: Math.floor(params.minLength),
    maxLen: ranges.length,
    maxExp: ranges.exposure,
    // The search already caps offlevel, so the slider only needs to reach that cap.
    offLevelCap: Math.ceil(params.maxOffLevelRatio * 100 * 10) / 10,
  }
  return (
    <div className="filters">
      <div className="note">{t('Computed from elevation data, not checked on site.', 'Aus Höhendaten berechnet, nicht vor Ort geprüft.')}</div>
      <h2>
        {t('Rigging', 'Rigg')}
        {active.length > 0 && (
          <button onClick={() => active.forEach((f) => f.clear())}>{t('reset all', 'alle zurücksetzen')}</button>
        )}
      </h2>
      <FallDepthSlider
        value={filters.minSag || bounds.sagFloor}
        min={SAG_MIN_PCT}
        lengthM={null}
        onChange={onSag}
      />
      <div className="note">
        {t(
          <>
            Hides the potential lines that would not clear the terrain at this depth, and draws the
            others at it. Up to {fixed(bounds.sagFloor, 1)} % nothing is hidden: every potential line clears that.
          </>,
          <>
            Blendet potenzielle Lines aus, die bei dieser Tiefe zu nah ans Gelände kämen, und zeichnet die
            anderen mit ihr. Bis {fixed(bounds.sagFloor, 1)} % wird nichts ausgeblendet: So viel Platz hat jede potenzielle Line.
          </>,
        )}
      </div>

      {children}

      <h2 style={{ marginTop: 14 }}>{t('Filters', 'Filter')}</h2>
      {/* Logarithmic, because the search spans a decade and the short end is where the
          choices are: half the found lines are under 150 m, which is a fifth of a linear track.
          The floor is the shortest line the pipeline will report rather than zero, both
          because a ratio needs a positive end and because nothing exists below it. */}
      <RangeSlider
        label={t('Length', 'Länge')}
        from={filters.minLength}
        to={Math.min(filters.maxLength, bounds.maxLen)}
        min={bounds.minLen}
        max={bounds.maxLen}
        step={10}
        unit=" m"
        log
        onChange={(from, to) => {
          // At either end of the track the filter stops filtering rather than pinning
          // itself to a number that came from whichever dataset happened to be loaded.
          onFilter({
            minLength: from <= bounds.minLen ? 0 : from,
            maxLength: to >= bounds.maxLen ? Infinity : to,
          })
        }}
      />
      <Slider label={t('Min exposure (air below)', 'Min. Luft unter der Line')} value={filters.minExposure} min={0} max={bounds.maxExp} step={1} unit=" m" onChange={(minExposure) => onFilter({ minExposure })} />
      <Slider label={t('Max canopy blocked, estimated', 'Max. Anteil in Bäumen, geschätzt')} value={filters.maxCanopy} min={0} max={100} step={1} unit=" %" onChange={(maxCanopy) => onFilter({ maxCanopy })} />
      <Slider
        label={t('Max offlevel', 'Max. Offlevel')}
        value={Math.min(filters.maxOffLevel, bounds.offLevelCap)}
        min={0}
        max={bounds.offLevelCap}
        step={0.1}
        unit={t(' % of span', ' % der Länge')}
        // At the top of the track the filter stops filtering, the way Length does at either
        // end. The track's ceiling is the cap the pipeline already applied, so a thumb
        // parked there is asking for every line there is -- and holding 3 rather than the
        // default kept it in the link and in the count of what is being narrowed, both of
        // which said something was being filtered out when nothing was.
        onChange={(v) =>
          onFilter({ maxOffLevel: v >= bounds.offLevelCap ? FILTER_DEFAULTS.maxOffLevel : v })
        }
      />
      <div className="note">
        {t(
          <>
            Every line keeps its distance from the terrain, but not from trees. A line with a high
            &ldquo;blocked&rdquo; figure runs through the trees and is not walkable as-is. The
            filter only knows the search&rsquo;s estimate of the trees; an open line has them
            measured in most states, and can turn out worse.
          </>,
          <>
            Alle Lines halten Abstand zum Gelände, aber nicht zu Bäumen. Eine Line mit hohem
            Anteil „in Bäumen“ läuft durch die Bäume und ist so nicht begehbar. Der Filter kennt nur
            die Schätzung der Suche. Bei einer geöffneten Line sind die Bäume in den meisten
            Bundesländern gemessen, und der Anteil kann höher ausfallen.
          </>,
        )}
      </div>
      <label className="check">
        <input type="checkbox" checked={filters.protectedToo > 0} onChange={(e) => onFilter({ protectedToo: Number(e.target.checked) })} />
        {t('Show lines in protected areas too', 'Auch Lines in Schutzgebieten zeigen')}
      </label>
      <div className="note">
        {t(
          'Hidden otherwise: lines with an anchor in a nature reserve, national park or natural monument, or passing over one.',
          'Sonst ausgeblendet: Lines mit einem Anker in einem Naturschutzgebiet, Nationalpark oder Naturdenkmal, und solche, die darüber führen.',
        )}
      </div>
    </div>
  )
}
