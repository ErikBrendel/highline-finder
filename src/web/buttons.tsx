import { t } from './i18n.js'

export const CloseButton = ({ onClick, disabled = false, title = t('Close', 'Schließen') }: {
  onClick: () => void
  disabled?: boolean
  title?: string
}) => (
  <button className="close" onClick={onClick} disabled={disabled} title={title} aria-label={t('Close', 'Schließen')}>&times;</button>
)

export const FullViewButton = ({ onClick, title }: { onClick: () => void; title: string }) => (
  <button className="fullview" onClick={onClick} title={title}>
    <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5" />
    </svg>
    {t('full view', 'Vollbild')}
  </button>
)
