import { useEffect, type ReactNode } from 'react'
import { t } from './i18n.js'
import { spanGeometry, type LatLon } from './planPoints.js'
import { publicAbout } from './publicAbout.js'
import { PUBLIC_SPOTS } from './publicSpots.js'
import { LineList, PanelHead, SpotRow, away, centreOf, spotSize, type Lit } from './spotLists.js'
import { spotTitle, spotsInOrder, type Spot } from './spots.js'
import type { Spots } from './useSpots.js'

/** The public spots, and the lines of the open one: to look at, or to keep a copy of. */
export function PublicPanel({ spots, fullView, centre, onLit, onFocus, onBack, onClose }: {
  spots: Spots
  /** The button that shows the open spot in 3D. */
  fullView: ReactNode
  /** Where the map is looking, to tell how far each spot is. */
  centre: LatLon | null
  onLit: (lit: Lit | null) => void
  onFocus: (spot: Spot) => void
  /** Out of the open spot, to the list. */
  onBack: () => void
  onClose: () => void
}) {
  const { open, spot } = spots
  useEffect(() => () => onLit(null), [onLit])

  if (!spot || open.kind !== 'public') {
    return (
      <aside className="spots" data-public>
        <PanelHead title={t('Public lines', 'Öffentliche Lines')} onClose={onClose} />
        <ul className="spotlist">
          {spotsInOrder(PUBLIC_SPOTS).map((s) => (
            <SpotRow
              key={s.id}
              title={spotTitle(s)}
              sub={`${spotSize(s)}${centre ? ` · ${away(spanGeometry(centre, centreOf(s)).length)}` : ''}`}
              active={false}
              secret={false}
              lit={{ spot: s.id, line: null }}
              onLit={onLit}
              onOpen={() => {
                spots.openPublic(s.id, null)
                onFocus(s)
              }}
            />
          ))}
        </ul>
      </aside>
    )
  }

  return (
    <aside className="spots" data-public>
      <PanelHead title={spotTitle(spot)} back={{ go: onBack, disabled: false }} onClose={onClose} />
      <div className="about">{publicAbout()[spot.name]}</div>
      <LineList
        lines={spot.lines}
        at={open.line}
        holding={false}
        litAs={spot.id}
        onLit={onLit}
        onOpen={(i) => spots.openPublic(spot.id, i)}
        onClose={spots.close}
      />
      <div className="row">
        <button className="primary" onClick={spots.saveCopy} title={t('Keep these lines among your own, where you can change them', 'Diese Lines zu deinen eigenen legen, wo du sie ändern kannst')}>{t('Save a copy', 'Kopie speichern')}</button>
        {fullView}
        <button onClick={spots.leaveSpot}>{t('Close spot', 'Spot schließen')}</button>
      </div>
    </aside>
  )
}
