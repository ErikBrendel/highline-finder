import { useEffect, useState, type MouseEvent, type ReactNode } from 'react'
import { DEV_MODE, setDevMode } from './devMode.js'
import { Dialog } from './Dialog.js'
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
const CONTACT = <a href="mailto:kontakt@highline-finder.org">kontakt@highline-finder.org</a>

const About = ({ onImport }: { onImport: (e: MouseEvent<HTMLButtonElement>) => void }) => (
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
              Trees and roofs are measured too, except in Schleswig-Holstein. There, and in the
              filters everywhere, trees are estimated from satellite images and can be metres off.
              Roads, water and most buildings come from OpenStreetMap. Where the map is dark, outside
              Germany, there is no data.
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
              sein, und Steinbrüche verändern sich. Auch Bäume und Dächer sind gemessen, außer in
              Schleswig-Holstein. Dort und überall in den Filtern sind die Bäume aus Satellitenbildern
              geschätzt und können um Meter danebenliegen. Straßen, Wasser und die meisten Gebäude kommen
              aus OpenStreetMap. Wo die Karte dunkel ist, außerhalb Deutschlands, gibt es keine Daten.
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
            request that opens it. Chat apps may ask for its preview picture, whose map comes from the BKG.
          </p>,
          <p>
            Kein Konto, keine Cookies, kein Tracking. Karten und Höhen kommen von den
            Landesvermessungsämtern und anderen öffentlichen Diensten, die deine IP-Adresse und das
            angesehene Gebiet sehen. Ein Teil läuft über einen kleinen Server dieses Projekts, der nichts
            protokolliert. Gesuchte Ortsnamen gehen an Photon von komoot. Ein geteilter Link enthält die
            Koordinaten der Line, und ebenso die Anfrage, die ihn öffnet. Chat-Apps rufen dazu eventuell ein Vorschaubild ab,
            dessen Karte vom BKG kommt.
          </p>,
        )}
      </section>
      <section>
        <h3>{t('Feedback and contact', 'Feedback und Kontakt')}</h3>
        {t(
          <>
            <p>
              Something wrong, missing or confusing? Write to {CONTACT}, best with the link to the line, or{' '}
              <a href={`${REPO}/issues`} target="_blank" rel="noreferrer">open an issue on GitHub</a>. Issues are
              public, so leave out spots you want to keep quiet.
            </p>
            <p>
              Should a place not be shown here, because of access, nature or the people who live there? Write to
              the same address, and potential lines there are taken out.
            </p>
          </>,
          <>
            <p>
              Etwas ist falsch, fehlt oder ist verwirrend? Schreib an {CONTACT}, am besten mit dem Link zur Line,
              oder{' '}
              <a href={`${REPO}/issues`} target="_blank" rel="noreferrer">erstell ein Issue auf GitHub</a>. Issues
              sind öffentlich, also lass Spots weg, die geheim bleiben sollen.
            </p>
            <p>
              Ein Ort soll hier nicht auftauchen, wegen Zugang, Natur oder Anwohnern? Schreib an dieselbe Adresse,
              dann nehmen wir die potenziellen Lines dort heraus.
            </p>
          </>,
        )}
      </section>
    </div>
  </>
)

/** As long as `guide-leave` in styles.css. */
const LEAVING_MS = 430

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
  /** Closed already, and on the page for as long as the card takes to fly to the button that opens it again. */
  const [closing, setClosing] = useState(false)
  useEffect(() => {
    if (!closing) return
    const gone = setTimeout(onClose, LEAVING_MS)
    return () => clearTimeout(gone)
  }, [closing, onClose])

  return (
    <Dialog
      title="Highline Finder"
      closing={closing}
      onClose={() => setClosing(true)}
      extras={
        <div className="languages" role="group" aria-label={t('Language', 'Sprache')}>
          {(Object.keys(LANGUAGES) as Lang[]).map((lang) => (
            <button key={lang} lang={lang} aria-pressed={lang === current} onClick={() => setLang(lang)}>
              {LANGUAGES[lang]}
            </button>
          ))}
        </div>
      }
    >
      <About onImport={(e) => { onOpenMine(); e.currentTarget.closest('dialog')!.close() }} />
      <TileCache />
      <DevSwitch />
    </Dialog>
  )
}

/** Asks before switching on, so that nobody lands among unfinished things by a stray click. */
function DevSwitch() {
  const [asking, setAsking] = useState(false)
  if (DEV_MODE) {
    return (
      <div className="housekeeping">
        {t(
          'Developer mode is on: the filters can add urban lines, from a roof, near Berlin only. Lines can also be planned in France, Switzerland, Liechtenstein, Austria, England, Wales and Norway, with heights only.',
          'Der Entwicklermodus ist an: Die Filter können urbane Lines von Dächern dazunehmen, nur im Raum Berlin. Planen geht auch in Frankreich, der Schweiz, Liechtenstein, Österreich, England, Wales und Norwegen, aber nur mit Höhendaten.',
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
          only, with a filter for them, and planning in some other countries. The page reloads.
        </p>,
        <p>
          <b>Entwicklermodus einschalten?</b> Er zeigt Unfertiges: urbane Lines von Dächern, nur im Raum
          Berlin, mit einem Filter dafür, und Planen in einigen anderen Ländern. Die Seite lädt neu.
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

