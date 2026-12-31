import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  depths, HARNESS_ABOVE_M, LEASH_M, REFERENCE_WALKER_KG, REFERENCE_WEBBING, referencePretension, WEBBINGS, type Rig,
} from './rig.js'
import { decimal, fixed, t } from './i18n.js'
import { Slider } from './Slider.js'

const MAX_PCT = 25
const BACKUP_FALL_SIMULATOR = 'https://data.slacklineinternational.org/publications/highline/backup-fall/'

/**
 * The one rigging control a line has: how deep the line goes at midspan, as a share of its span.
 *
 * Walking sag, a leash fall and a backup fall all come out close to a fixed fraction of span for a
 * given rig, so one number stands for the whole rig. Turning a rig into it is the calculator's job,
 * behind the "?", and kept off the line view on purpose.
 */
export function FallDepthSlider({ value, min, lengthM, onChange }: {
  value: number; min: number
  /** The open line's span, which the calculator starts from. */
  lengthM: number | null
  onChange: (pct: number) => void
}) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Slider
        label={t('Fall depth', 'Falltiefe')}
        value={value}
        min={min}
        max={MAX_PCT}
        step={0.5}
        unit={t(' % of span', ' % der Länge')}
        format={(v) => fixed(v, 1)}
        onHelp={() => setOpen(true)}
        onChange={onChange}
      />
      {open && createPortal(
        <RigCalculator
          pct={value}
          lengthM={lengthM}
          onPlan={(pct) => {
            onChange(Math.min(MAX_PCT, Math.max(min, Math.round(pct * 2) / 2)))
            setOpen(false)
          }}
          onClose={() => setOpen(false)}
        />,
        document.body,
      )}
    </>
  )
}

const leashFallLabel = () => t('Leash fall', 'Leash-Fall')

/** The materials and make-ups the webbings are listed with; what is not here reads the same in German. */
const IN_GERMAN: Record<string, string> = {
  hybrid: 'Hybrid',
  polyester: 'Polyester',
  nylon: 'Nylon',
  'polyester sheath, UHMWPE core': 'Polyestermantel, UHMWPE-Kern',
  'UHMWPE core, polyester and Vectran shell': 'UHMWPE-Kern, Mantel aus Polyester und Vectran',
  'UHMWPE, polyester jacket': 'UHMWPE, Polyestermantel',
  '100 % polyester': '100 % Polyester',
  'tubular polyester': 'Polyester-Schlauchband',
  'tubular polyamide': 'Polyamid-Schlauchband',
  'tubular nylon': 'Nylon-Schlauchband',
}
const madeOf = (text: string) => t(text, IN_GERMAN[text] ?? text)

const stretchText = (curve: [number, number][]) => curve.map(([kn, pct]) => `${decimal(pct)} % @ ${kn} kN`).join(', ')

function RigCalculator({ pct, lengthM, onPlan, onClose }: {
  pct: number; lengthM: number | null
  onPlan: (pct: number) => void
  onClose: () => void
}) {
  const start = Math.round(lengthM ?? 150)
  const [webbing, setWebbing] = useState(REFERENCE_WEBBING)
  const [pretensionKn, setPretension] = useState(Math.round(referencePretension(start) * 2) / 2)
  const [walkerKg, setWalker] = useState(REFERENCE_WALKER_KG)
  const [length, setLength] = useState(start)
  const [slack, setSlack] = useState(Math.max(1, Math.round(start * 0.02)))

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const rig: Omit<Rig, 'webbing'> = { pretensionKn, walkerKg, lengthM: length, backupSlackM: slack }
  const mine = useMemo(() => depths({ ...rig, webbing }), [webbing, pretensionKn, walkerKg, length, slack])
  const leashFalls = useMemo(
    () => new Map(WEBBINGS.map((w) => [w.name, depths({ ...rig, webbing: w }).leashFall])),
    [pretensionKn, walkerKg, length, slack],
  )
  const share = (m: number) => (100 * m) / length
  const cases = [
    { what: t('Walking', 'Laufen'), m: mine.walking, note: t('standing at midspan', 'in der Mitte stehend') },
    { what: leashFallLabel(), m: mine.leashFall, note: t('the usual thing to plan for', 'damit plant man normalerweise') },
    { what: t('Backup fall', 'Backup-Fall'), m: mine.backupFall, note: t('the mainline failing', 'die Mainline versagt') },
  ]

  return (
    <div className="guidewrap" onClick={onClose}>
      <div className="guide rigcalc" role="dialog" aria-modal="true" aria-label={t('Rig calculator', 'Rigg-Rechner')} onClick={(e) => e.stopPropagation()}>
        <div className="head">
          <strong>{t('Rig calculator', 'Rigg-Rechner')}</strong>
          <button className="close" onClick={onClose}>{t('close', 'schließen')}</button>
        </div>
        <div className="body">
          {t(
            <>
              <p>
                The fall depth is how far below the straight anchor-to-anchor line the webbing goes at
                midspan, as a share of span. The ground has to stay 3 m below that, for the walker
                hanging under it. Yours is at <b>{fixed(pct, 1)} %</b>. Describe a rig here to see what
                it should be.
              </p>
              <p>
                Every line starts at 5 %, the depth the program searched at. <b>Lines under about 200 m
                usually go deeper than that</b>, so plan yours here before you trust its clearance. The
                calculator opens with {REFERENCE_WEBBING.name} at the pretension your span is usually
                rigged at: about 2 kN for 50 m lines, 6 kN at 250 m and 12 kN from 600 m. Only the short end is measured; the rest is pieced together from
                grip ratings, record reports and LineGrip's figures for lines over 500 m.
              </p>
            </>,
            <>
              <p>
                Die Falltiefe sagt, wie weit das Webbing in der Mitte unter die gerade Verbindung der Anker
                kommt, als Anteil der Länge. Darunter müssen noch 3 m bis zum Boden frei bleiben, für die
                Person, die an der Leash hängt. Deine steht auf <b>{fixed(pct, 1)} %</b>. Beschreib hier ein
                Rigg, um zu sehen, wie groß sie sein sollte.
              </p>
              <p>
                Jede Line beginnt bei 5 %, damit hat das Programm gesucht. <b>Lines unter etwa 200 m kommen
                meist tiefer</b>, also rechne deine hier durch, bevor du dich auf ihren Abstand verlässt. Der
                Rechner startet mit {REFERENCE_WEBBING.name} und der Vorspannung, die bei deiner Länge üblich
                ist: etwa 2 kN bei 50 m, 6 kN bei 250 m und 12 kN ab 600 m. Gemessen sind nur die Werte für kurze
                Lines, der Rest ist aus Grip-Angaben, Rekordberichten und den Zahlen von LineGrip für Lines
                über 500 m zusammengesetzt.
              </p>
            </>,
          )}

          <label className="rigpick">
            <span>{t('Webbing', 'Webbing')}</span>
            <select value={webbing.name} onChange={(e) => setWebbing(WEBBINGS.find((w) => w.name === e.target.value)!)}>
              {WEBBINGS.map((w) => (
                <option key={w.name} value={w.name}>{w.name} ({w.maker}, {madeOf(w.material)})</option>
              ))}
            </select>
          </label>
          <Slider label={t('Pretension', 'Vorspannung')} value={pretensionKn} min={0.5} max={20} step={0.5} unit=" kN" format={(v) => fixed(v, 1)} onChange={setPretension} />
          <Slider label={t('Walker', 'Gewicht der Person')} value={walkerKg} min={40} max={120} step={1} unit=" kg" onChange={setWalker} />
          <Slider label={t('Span', 'Länge')} value={length} min={20} max={1500} step={10} unit=" m" onChange={setLength} />
          <Slider label={t('Backup slack', 'Backup-Überlänge')} value={slack} min={0} max={Math.max(10, Math.round(length * 0.08))} step={0.5} unit={t(' m longer than span', ' m länger als die Line')} onChange={setSlack} />

          <table className="rigcases">
            <tbody>
              {cases.map((c) => (
                <tr key={c.what}>
                  <td><b>{c.what}</b><br /><span>{c.note}</span></td>
                  <td>{fixed(share(c.m), 1)} %</td>
                  <td>{fixed(c.m, 1)} m</td>
                  <td><button onClick={() => onPlan(share(c.m))}>{t('plan for this', 'damit planen')}</button></td>
                </tr>
              ))}
            </tbody>
          </table>

          <h3>{t('What sets it', 'Wovon sie abhängt')}</h3>
          {t(
            <ul>
              <li>
                <b>Pretension and span</b> do most of it. Longer lines are rigged tighter, so a
                leash fall goes from about 8 % at 50 m to about 3 % from 600 m.
              </li>
              <li>
                <b>Material</b> barely does once the pretension is set. Makers give Dyneema, hybrid,
                Vectran and polyester webbings overlapping tension ranges (Balance: 1-4.5 kN for Blue
                and Spider Silk MK4/MK5, 1.5-6 kN for Mantra), and over those ranges their leash falls
                overlap almost completely.
              </li>
              <li>
                <b>Nylon</b> is the exception: rigged softer (about 2 kN) and stretchier, it falls
                roughly half as deep again. It is a short-line webbing, sold for lines up to about 250 m.
              </li>
            </ul>,
            <ul>
              <li>
                <b>Vorspannung und Länge</b> machen das meiste aus. Längere Lines werden straffer geriggt,
                deshalb sinkt der Leash-Fall von etwa 8 % bei 50 m auf etwa 3 % ab 600 m.
              </li>
              <li>
                <b>Das Material</b> macht bei gleicher Vorspannung kaum etwas aus. Die Hersteller nennen für
                Webbings aus Dyneema, Hybrid, Vectran und Polyester überlappende Spannungsbereiche (Balance:
                1–4,5 kN für Blue und Spider Silk MK4/MK5, 1,5–6 kN für Mantra), und darin sind auch die
                Leash-Fälle fast gleich tief.
              </li>
              <li>
                <b>Nylon</b> ist die Ausnahme: weicher geriggt (etwa 2 kN) und dehnbarer, fällt man damit rund
                anderthalbmal so tief. Es ist ein Webbing für kurze Lines, verkauft für bis zu etwa 250 m.
              </li>
            </ul>,
          )}

          <h3>{t('Webbings', 'Webbings')}</h3>
          <p>
            {t(
              'Stretch as the retailer publishes it. The last column is the leash fall at the pretension, walker and span above. Pick a row to use it.',
              'Dehnung laut Händler. Die letzte Spalte ist der Leash-Fall bei Vorspannung, Gewicht und Länge von oben. Klick auf eine Zeile, um das Webbing zu nehmen.',
            )}
          </p>
          <div className="rigtablewrap">
            <table className="rigwebbings">
              <thead>
                <tr><th>Webbing</th><th>{t('Made of', 'Material')}</th><th>g/m</th><th>{t('Stretch', 'Dehnung')}</th><th>{leashFallLabel()}</th></tr>
              </thead>
              <tbody>
                {WEBBINGS.map((w) => (
                  <tr key={w.name} data-active={w === webbing || undefined} onClick={() => setWebbing(w)}>
                    <td>
                      <a href={w.url} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()}>{w.name}</a>
                      <br /><span>{w.maker}</span>
                    </td>
                    <td>{madeOf(w.makeup)}</td>
                    <td>{decimal(w.gPerM)}</td>
                    <td>{stretchText(w.curve)}</td>
                    <td>{fixed(share(leashFalls.get(w.name)!), 1)} %</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <h3>{t('What this leaves out', 'Was hier fehlt')}</h3>
          {t(
            <ul>
              <li>
                Falls lose nothing here, so they are worst cases: real webbing turns part of a fall into
                heat. The leash fall drops the harness from {HARNESS_ABOVE_M} m above the webbing to{' '}
                {LEASH_M} m below it.
              </li>
              <li>
                Stretch between and beyond the published points is drawn as straight lines from zero,
                which is rough where a maker gives one point. Sky Diamond's maker claims under 3 % at
                10 kN against the 3.8 % listed here.
              </li>
              <li>
                The webbing's own weight counts as half of it hung at midspan, which is exact for the
                sag and rough for the falls.
              </li>
              <li>
                The backup is taken to be the same webbing as the mainline, and the line a single
                webbing end to end.
              </li>
              <li>
                For a full backup fall model with segments, use the ISA's{' '}
                <a href={BACKUP_FALL_SIMULATOR} target="_blank" rel="noreferrer">backup fall simulator</a>.
              </li>
            </ul>,
            <ul>
              <li>
                Stürze verlieren hier keine Energie, es sind also schlimmste Fälle: Echtes Webbing wandelt
                einen Teil in Wärme um. Beim Leash-Fall fällt der Gurt von {decimal(HARNESS_ABOVE_M)} m über dem
                Webbing auf {decimal(LEASH_M)} m darunter.
              </li>
              <li>
                Zwischen und jenseits der veröffentlichten Punkte verläuft die Dehnung in geraden Linien ab
                null. Das ist grob, wenn ein Hersteller nur einen Punkt nennt. Der Hersteller von Sky Diamond
                gibt unter 3 % bei 10 kN an, hier stehen 3,8 %.
              </li>
              <li>
                Das Eigengewicht des Webbings zählt zur Hälfte, in der Mitte angehängt. Für den Durchhang ist
                das exakt, für die Stürze grob.
              </li>
              <li>
                Für das Backup ist dasselbe Webbing angenommen wie für die Mainline, und für die Line ein
                einziges Webbing von Anker zu Anker.
              </li>
              <li>
                Ein vollständiges Modell des Backup-Falls mit Segmenten ist der{' '}
                <a href={BACKUP_FALL_SIMULATOR} target="_blank" rel="noreferrer">Backup Fall Simulator</a> der ISA.
              </li>
            </ul>,
          )}
        </div>
      </div>
    </div>
  )
}
