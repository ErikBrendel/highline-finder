import { useEffect, useState, type ReactNode } from 'react'
import { CloseButton } from './buttons.js'
import { DEV_MODE, setDevMode } from './devMode.js'
import { fixed, setLang, t, useLang, type Lang } from './i18n.js'
import { cacheStats, clearTileCache } from './tileCache.js'

const REPO = 'https://github.com/ErikBrendel/highline-finder'

const Feature = ({ kind, icon, title, children }: {
  kind: 'explore' | 'plan' | 'share'
  /** Path data for a 24 px box. */
  icon: string
  title: string
  children: ReactNode
}) => (
  <section data-kind={kind}>
    <h2>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d={icon} /></svg>
      {title}
    </h2>
    {children}
  </section>
)

/**
 * What this is, for someone who arrived at the map: what one can do here, large, and the small print below.
 *
 * What the lines on the map are comes first, because they are what is on screen and explain nothing
 * of themselves: least of all that no person has looked at them.
 */
const About = ({ onImport }: { onImport: () => void }) => (
  <>
    <div className="features">
      <Feature kind="explore" title={t('Explore lines', 'Lines entdecken')} icon="M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3zM9 3v15M15 6v15">
        {t(
          <>
            <p>
              <b>Potential lines</b> are computed from elevation data all over Germany. Nobody has checked
              them, and many cannot be rigged.
            </p>
            <p><b>Public lines</b> were really rigged, at festivals for example.</p>
            <p>Zoom in and click a line to see its profile.</p>
          </>,
          <>
            <p>
              <b>Potenzielle Lines</b> sind aus Höhendaten für ganz Deutschland berechnet. Niemand hat sie
              geprüft, und viele lassen sich nicht riggen.
            </p>
            <p><b>Öffentliche Lines</b> wurden wirklich geriggt, zum Beispiel auf Festivals.</p>
            <p>Zoom hinein und klick auf eine Line, um ihr Profil zu sehen.</p>
          </>,
        )}
      </Feature>
      <Feature kind="plan" title={t('Plan your own', 'Eigene planen')} icon="M3 7q9 8 18 0M3 4v16M21 4v16">
        {t(
          <>
            <p>Press <b>Plan a line</b> and tap the map twice, once for each anchor.</p>
            <p>You see length, height, trees and clearance, as a profile and in 3D.</p>
            <p>Drag the anchors, or let <b>optimise</b> look for better ones nearby.</p>
          </>,
          <>
            <p>Drück auf <b>Line planen</b> und tipp zweimal auf die Karte, einmal für jeden Anker.</p>
            <p>Du siehst Länge, Höhe, Bäume und Bodenabstand, als Profil und in 3D.</p>
            <p>Zieh die Anker, oder lass mit <b>optimieren</b> in der Nähe nach besseren suchen.</p>
          </>,
        )}
      </Feature>
      <Feature kind="share" title={t('Save and share', 'Speichern und teilen')} icon="M8.6 10.7l6.8-4M8.6 13.3l6.8 4M9 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0M21 5a3 3 0 1 1-6 0 3 3 0 0 1 6 0M21 19a3 3 0 1 1-6 0 3 3 0 0 1 6 0">
        {t(
          <>
            <p>Keep your lines in this browser, grouped into spots.</p>
            <p><b>share</b> makes a link to exactly what you see. Whoever opens it can change the line and send it back.</p>
            <p>Lines exported from another browser? <button onClick={onImport}>Import them</button></p>
          </>,
          <>
            <p>Speichere deine Lines in diesem Browser, nach Spots geordnet.</p>
            <p><b>teilen</b> macht einen Link zu genau dem, was du siehst. Wer ihn öffnet, kann die Line ändern und zurückschicken.</p>
            <p>Lines aus einem anderen Browser exportiert? <button onClick={onImport}>Importieren</button></p>
          </>,
        )}
      </Feature>
    </div>

    <div className="fineprint">
      <section>
        <h3>{t('Data', 'Daten')}</h3>
        {t(
          <>
            <p>
              Terrain is the state surveys&rsquo; 1 m laser scan. It can be years old, and quarries change.
              Trees and roofs are measured too, except in Thuringia and Schleswig-Holstein. There, and in
              the filters everywhere, trees are estimated from satellite images and can be metres off.
              Roads, water and most buildings come from OpenStreetMap.
            </p>
            <p>
              Potential lines in nature reserves, national parks and natural monuments are hidden, unless the
              filters say otherwise. Landscape and bird protection areas are not marked, and nor are seasonal
              closures: for rocks, look at{' '}
              <a href="https://www.dav-felsinfo.de" target="_blank" rel="noreferrer">dav-felsinfo.de</a>.
            </p>
            <div className="warn">
              <b>Not in the data:</b> who owns the ground, what is allowed there, whether a tree or rock
              holds. Access, permission and the judgement to rig stay with you.
            </div>
          </>,
          <>
            <p>
              Das Gelände stammt aus den 1-m-Laserscans der Landesvermessungsämter. Sie können Jahre alt
              sein, und Steinbrüche verändern sich. Auch Bäume und Dächer sind gemessen, außer in Thüringen
              und Schleswig-Holstein. Dort und überall in den Filtern sind die Bäume aus Satellitenbildern
              geschätzt und können um Meter danebenliegen. Straßen, Wasser und die meisten Gebäude kommen
              aus OpenStreetMap.
            </p>
            <p>
              Potenzielle Lines in Naturschutzgebieten, Nationalparks und Naturdenkmalen sind ausgeblendet,
              außer die Filter sagen es anders. Landschafts- und Vogelschutzgebiete sind nicht markiert, und
              zeitweise Sperrungen auch nicht: Für Felsen hilft{' '}
              <a href="https://www.dav-felsinfo.de" target="_blank" rel="noreferrer">dav-felsinfo.de</a>.
            </p>
            <div className="warn">
              <b>Nicht in den Daten:</b> wem der Boden gehört, was dort erlaubt ist, ob ein Baum oder Fels
              hält. Zugang, Erlaubnis und die Entscheidung zu riggen liegen bei dir.
            </div>
          </>,
        )}
      </section>
      <section>
        <h3>{t('Privacy', 'Datenschutz')}</h3>
        {t(
          <p>
            No account, cookies or tracking. Maps and heights load from the state surveys and other
            public services, which see your IP address and the area you look at. Some of it passes
            through a small server of this project, which keeps no log. Place names you search for go to
            komoot&rsquo;s Photon. A shared link contains the line&rsquo;s coordinates, and so does the
            request that opens it.
          </p>,
          <p>
            Kein Konto, keine Cookies, kein Tracking. Karten und Höhen kommen von den
            Landesvermessungsämtern und anderen öffentlichen Diensten, die deine IP-Adresse und das
            angesehene Gebiet sehen. Ein Teil läuft über einen kleinen Server dieses Projekts, der nichts
            protokolliert. Gesuchte Ortsnamen gehen an Photon von komoot. Ein geteilter Link enthält die
            Koordinaten der Line, und ebenso die Anfrage, die ihn öffnet.
          </p>,
        )}
      </section>
      <section>
        <h3>Feedback</h3>
        {t(
          <p>
            Something wrong, missing or confusing?{' '}
            <a href={`${REPO}/issues`} target="_blank" rel="noreferrer">Open an issue on GitHub</a>, best
            with the link to the line. Issues are public, so leave out spots you want to keep quiet.
          </p>,
          <p>
            Etwas ist falsch, fehlt oder ist verwirrend?{' '}
            <a href={`${REPO}/issues`} target="_blank" rel="noreferrer">Erstell ein Issue auf GitHub</a>, am
            besten mit dem Link zur Line. Issues sind öffentlich, also lass Spots weg, die geheim bleiben sollen.
          </p>,
        )}
      </section>
    </div>
  </>
)

const LANGUAGES: Record<Lang, string> = { en: 'English', de: 'Deutsch' }

export function Guide({
  onClose,
  onOpenMine,
}: {
  onClose: () => void
  /** Opens the list of kept lines, which is where a file of them is imported. */
  onOpenMine: () => void
}) {
  const current = useLang()
  /**
   * Kept on the page until it has finished leaving.
   *
   * CSS cannot animate an element that is being removed, so closing sets a flag instead of
   * unmounting, the stylesheet plays the arrival backwards, and `onClose` is called when that
   * animation ends. Every way out goes through `leave` for that reason -- the backdrop, the button
   * and Escape -- so none of them can skip the flight back to the corner the guide came from.
   */
  const [closing, setClosing] = useState(false)
  const leave = () => setClosing(true)

  /**
   * A backstop, because the failure this guards against is one that has already happened once.
   *
   * Unmounting hangs off `animationend`, and an animation that never runs never ends -- the first
   * version of the leaving animation reused the arrival's name, so the browser did not restart it,
   * nothing fired, and the invisible backdrop stayed over the page eating clicks. Whatever the
   * stylesheet does or fails to do, the dialog goes after this.
   */
  useEffect(() => {
    if (!closing) return
    const late = setTimeout(onClose, 900)
    return () => clearTimeout(late)
  }, [closing, onClose])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') leave()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  return (
    <div className="guidewrap" data-closing={closing || undefined} onClick={leave}>
      <div
        className="guide"
        role="dialog"
        aria-modal="true"
        aria-label={t('About Highline Finder', 'Über Highline Finder')}
        onClick={(e) => e.stopPropagation()}
        // On the card rather than the backdrop: the card is what moves, and the two animations are
        // not the same length. Guarded, because the arrival ends here too.
        onAnimationEnd={() => closing && onClose()}
      >
        <div className="head">
          <strong>Highline Finder</strong>
          <div className="languages" role="group" aria-label={t('Language', 'Sprache')}>
            {(Object.keys(LANGUAGES) as Lang[]).map((lang) => (
              <button key={lang} lang={lang} aria-pressed={lang === current} onClick={() => setLang(lang)}>
                {LANGUAGES[lang]}
              </button>
            ))}
          </div>
          <CloseButton onClick={leave} />
        </div>
        <div className="body">
          <About onImport={() => { onOpenMine(); leave() }} />
          <TileCache />
          <DevSwitch />
        </div>
      </div>
    </div>
  )
}

/** Asks before switching on, so that nobody lands among unfinished things by a stray click. */
function DevSwitch() {
  const [asking, setAsking] = useState(false)
  if (DEV_MODE) {
    return (
      <div className="housekeeping">
        {t(
          'Developer mode is on: the filters can add urban lines, from a roof, near Berlin only.',
          'Der Entwicklermodus ist an: Die Filter können urbane Lines von Dächern dazunehmen, nur im Raum Berlin.',
        )}{' '}
        <button onClick={() => setDevMode(false)}>{t('Turn off', 'Ausschalten')}</button>
      </div>
    )
  }
  if (!asking) {
    return (
      <div className="housekeeping">
        <button onClick={() => setAsking(true)}>{t('Developer mode (work in progress)', 'Entwicklermodus (in Arbeit)')}</button>
      </div>
    )
  }
  return (
    <div className="housekeeping">
      {t(
        <p>
          <b>Switch on developer mode?</b> It shows unfinished things: urban lines, from a roof, near Berlin
          only, with a filter for them. The page reloads.
        </p>,
        <p>
          <b>Entwicklermodus einschalten?</b> Er zeigt Unfertiges: urbane Lines von Dächern, nur im Raum
          Berlin, mit einem Filter dafür. Die Seite lädt neu.
        </p>,
      )}
      <button onClick={() => setDevMode(true)}>{t('Switch on', 'Einschalten')}</button>
      <button onClick={() => setAsking(false)}>{t('Cancel', 'Abbrechen')}</button>
    </div>
  )
}

/**
 * Basemap tiles are served with `no-cache`, so they are cached in IndexedDB instead. Showing the
 * size makes that visible rather than mysterious, and gives a way out if it ever misbehaves.
 */
function TileCache() {
  const [stats, setStats] = useState(cacheStats())
  useEffect(() => {
    // Reads an in-memory index, so polling costs nothing and keeps the figure live as tiles load.
    const t = setInterval(() => setStats(cacheStats()), 2000)
    return () => clearInterval(t)
  }, [])
  return (
    <div className="housekeeping">
      {t(
        `${stats.count} map tiles kept on this device, ${fixed(stats.bytes / 1048576, 0)} MB.`,
        `${stats.count} Kartenkacheln auf diesem Gerät gespeichert, ${fixed(stats.bytes / 1048576, 0)} MB.`,
      )}{' '}
      <button onClick={() => void clearTileCache().then(() => setStats(cacheStats()))}>{t('Clear', 'Löschen')}</button>
    </div>
  )
}

