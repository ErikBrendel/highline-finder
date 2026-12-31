import type { ReactNode } from 'react'
import { fixed, t } from './i18n.js'
import { spanGeometry, type LatLon } from './planPoints.js'
import { lineTitle, linesInOrder, type Spot, type SpotLine } from './spots.js'

/** What the panels of one's own and of the public spots have in common. */

/** What a list points at, to be lit on the map. */
export interface Lit {
  spot: string
  line: number | null
}

export const km = (m: number) => (m < 1000 ? `${Math.round(m)} m` : `${fixed(m / 1000, m < 10_000 ? 1 : 0)} km`)

export const away = (m: number) => t(`${km(m)} away`, `${km(m)} entfernt`)

export const centreOf = (s: Spot): LatLon => {
  const ends = s.lines.flatMap((l) => [l.a, l.b])
  return {
    lat: ends.reduce((sum, p) => sum + p.lat, 0) / ends.length,
    lon: ends.reduce((sum, p) => sum + p.lon, 0) / ends.length,
  }
}

/** How many lines a spot has, or how long its only one is. */
export const spotSize = ({ lines }: Spot) =>
  lines.length > 1 ? `${lines.length} ${t('lines', 'Lines')}` : `${Math.round(spanGeometry(lines[0]!.a, lines[0]!.b).length)} m`

export const PanelHead = ({ title, back, tag, onClose }: {
  title: string
  back?: { go: () => void; disabled: boolean }
  tag?: string
  /** Null while an edited line holds the panel open. */
  onClose: (() => void) | null
}) => (
  <div className="spotshead">
    {back && <button className="back" onClick={back.go} disabled={back.disabled} aria-label={t('All spots', 'Alle Spots')}>&larr;</button>}
    <strong>{title}</strong>
    {tag && <span className="unsaved">{tag}</span>}
    <button className="close" onClick={onClose ?? undefined} disabled={!onClose} aria-label={t('Close', 'Schließen')}>&times;</button>
  </div>
)

export const SpotRow = ({ title, sub, active, secret, lit, onLit, onOpen }: {
  title: string
  sub: ReactNode
  active: boolean
  secret: boolean
  lit: Lit
  onLit: (lit: Lit | null) => void
  onOpen: () => void
}) => (
  <li>
    <button
      data-active={active || undefined}
      data-secret={secret || undefined}
      onClick={() => {
        // Opening swaps this list for the spot's own, so the row is gone before the mouse leaves it.
        onLit(null)
        onOpen()
      }}
      title={active ? t('Click again to close', 'Zum Schließen noch einmal klicken') : undefined}
      onMouseEnter={() => onLit(lit)}
      onMouseLeave={() => onLit(null)}
    >
      <span className="title">{title}</span>
      <span className="sub">{sub}</span>
    </button>
  </li>
)

/** The lines of one spot. `children` are the controls beside a line, given its index. */
export const LineList = ({ lines, at, holding, litAs, onLit, onOpen, onClose, children }: {
  lines: SpotLine[]
  /** The open line's index. */
  at: number | null
  holding: boolean
  litAs: string
  onLit: (lit: Lit | null) => void
  onOpen: (index: number) => void
  onClose: () => void
  children?: (index: number) => ReactNode
}) => (
  <ul className="spotlist lines">
    {linesInOrder(lines).map(({ line, index: i, metres }) => (
      <li key={line.id}>
        <button
          data-active={i === at || undefined}
          disabled={holding && i !== at}
          onClick={() => (i === at ? onClose() : onOpen(i))}
          title={i === at ? t('Click again to close this line', 'Zum Schließen der Line noch einmal klicken') : undefined}
          onMouseEnter={() => onLit({ spot: litAs, line: i })}
          onMouseLeave={() => onLit(null)}
        >
          <span className="title">{lineTitle(line)}</span>
          <span className="sub">{Math.round(metres)} m</span>
        </button>
        {children?.(i)}
      </li>
    ))}
  </ul>
)
