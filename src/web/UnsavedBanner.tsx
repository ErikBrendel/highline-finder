import { useEffect } from 'react'
import { t } from './i18n.js'
import { download } from './SpotsPanel.js'
import type { Spots } from './useSpots.js'

/** Shown for as long as the browser refuses to store the saved lines. */
export function UnsavedBanner({ spots }: { spots: Spots }) {
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => e.preventDefault()
    addEventListener('beforeunload', warn)
    return () => removeEventListener('beforeunload', warn)
  }, [])
  return (
    <div className="unsaved" role="alert">
      <span>
        <strong>{t('Your last changes are not saved.', 'Deine letzten Änderungen sind nicht gespeichert.')}</strong>{' '}
        {t(
          'This browser refuses to store them: its storage is full, or switched off for this site. They are gone once you close this page, so export your lines to a file.',
          'Dieser Browser speichert sie nicht: Sein Speicher ist voll oder für diese Seite gesperrt. Sie sind weg, sobald du die Seite schließt, exportiere deine Lines also in eine Datei.',
        )}
      </span>
      <button onClick={async () => download(await spots.exportFile({ secret: true, encrypted: true }))}>{t('Export', 'Exportieren')}</button>
      <button onClick={spots.saveAgain}>{t('Try again', 'Noch einmal versuchen')}</button>
    </div>
  )
}
