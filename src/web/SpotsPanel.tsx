import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { t } from './i18n.js'
import { spanGeometry, type LatLon, type LineSpec } from './planPoints.js'
import {
  defaultLineName, lineTitle, nearbySpots, spotsInOrder, parseExport, spotHash, spotTitle, type ExportFile, type Spot,
} from './spots.js'
import { ShareButton } from './ShareButton.js'
import { LineList, PanelHead, SpotRow, away, centreOf, km, spotSize, type Lit } from './spotLists.js'
import type { Imported, MoveTarget, Spots } from './useSpots.js'
import { failureText } from './report.js'
import { useRemembered } from './remembered.js'

/** Enter keeps, Shift+Enter starts a new line of notes. */
const enterTo = (done: () => void) => (e: KeyboardEvent) => {
  if (e.key !== 'Enter' || e.shiftKey) return
  e.preventDefault()
  done()
}

/** A text box as tall as what is in it, so a name with notes under it is all on screen. */
function Grow({ value, onChange, placeholder, onEnter, autoFocus }: {
  value: string
  onChange: (v: string) => void
  placeholder: string
  onEnter?: () => void
  autoFocus?: boolean
}) {
  return (
    <textarea
      className="grow"
      rows={Math.max(1, value.split('\n').length)}
      value={value}
      placeholder={placeholder}
      autoFocus={autoFocus}
      onChange={(e) => onChange(e.target.value)}
      onKeyDown={onEnter ? enterTo(onEnter) : undefined}
    />
  )
}

/** A button that asks once more before it does something that cannot be undone. */
function Confirm({ label, sure, onConfirm }: { label: string; sure: string; onConfirm: () => void }) {
  const [asking, setAsking] = useState(false)
  useEffect(() => {
    if (!asking) return
    const timer = setTimeout(() => setAsking(false), 3000)
    return () => clearTimeout(timer)
  }, [asking])
  return (
    <button
      className="danger"
      data-asking={asking || undefined}
      onClick={(e) => {
        e.stopPropagation()
        if (asking) onConfirm()
        setAsking(!asking)
      }}
      title={asking ? t('Click again to confirm', 'Zum Bestätigen noch einmal klicken') : label}
    >
      {asking ? sure : label}
    </button>
  )
}

const wrongPassword = () => t('wrong password', 'falsches Passwort')
const cancel = () => t('Cancel', 'Abbrechen')
const showSecretFirst = () => t('Show secret spots first, from the top bar', 'Erst oben in der Leiste die geheimen Spots zeigen')

/** Keeps the open draft or found line, on its own or in a spot nearby. */
function SaveSheet({ spots, line, onDone }: { spots: Spots; line: LineSpec & { a: LatLon; b: LatLon }; onDone: () => void }) {
  const nearby = nearbySpots(spots.lib.spots, [line.a, line.b])
  const named = spots.open.kind === 'found' ? spots.open.name : spots.lib.draft?.name
  const [name, setName] = useState(named ?? '')
  const [into, setInto] = useState<string | null>(nearby.length === 1 ? nearby[0]!.spot.id : null)
  const target = nearby.find((n) => n.spot.id === into)?.spot
  const [secretChoice, setSecret] = useRemembered('highline-finder.save-secret', false)
  const canSecret = spots.secrets.shown
  const secret = secretChoice && canSecret

  const save = () => {
    spots.save({ into, name, secret }, line)
    onDone()
  }

  return (
    <div className="savesheet">
      <label>
        {target ? t('Name of the line', 'Name der Line') : t('Name of the spot', 'Name des Spots')}
        <Grow
          value={name}
          onChange={setName}
          placeholder={defaultLineName(line.a, line.b)}
          onEnter={save}
          autoFocus
        />
      </label>
      {nearby.length > 0 && (
        <div className="targets" role="radiogroup">
          {nearby.map(({ spot, metres }) => (
            <label key={spot.id}>
              <input type="radio" checked={into === spot.id} onChange={() => setInto(spot.id)} />
              {t(<>Add to <b>{spotTitle(spot)}</b></>, <>Zu <b>{spotTitle(spot)}</b> hinzufügen</>)} {spot.secret && <SecretTag />}
              <span className="sub">{away(metres)}</span>
            </label>
          ))}
          <label>
            <input type="radio" checked={into === null} onChange={() => setInto(null)} />
            {t('On its own', 'Eigener Spot')}
          </label>
        </div>
      )}
      {!target && (
        <label className="check" title={canSecret ? undefined : showSecretFirst()}>
          <input type="checkbox" checked={secret} disabled={!canSecret} onChange={(e) => setSecret(e.target.checked)} />
          {t('Secret spot', 'Geheimer Spot')}
          {!canSecret && <span className="sub">{t(' — show secret spots first', ' – erst die geheimen Spots zeigen')}</span>}
        </label>
      )}
      <span className="sub">
        {t(
          'Stays in this browser only. For another device, share or export it.',
          'Bleibt nur in diesem Browser. Für ein anderes Gerät teilen oder exportieren.',
        )}
      </span>
      <div className="row">
        <button className="primary" onClick={save}>{t('Save', 'Speichern')}</button>
        <button onClick={onDone}>{cancel()}</button>
      </div>
    </div>
  )
}

/**
 * Where one line of a spot can go instead: the draft line, a spot of its own, or another spot,
 * nearest first. Picking one moves it straight away; moving it back is the undo.
 */
function MoveTo({ spots, from, index }: { spots: Spots; from: Spot; index: number }) {
  const moved = from.lines[index]!
  const others = spots.lib.spots
    .filter((s) => s.id !== from.id)
    .map((s) => ({ s, metres: spanGeometry(moved.a, centreOf(s)).length }))
    .sort((p, q) => p.metres - q.metres)
  const targets: Record<string, MoveTarget> = {
    draft: { kind: 'draft' },
    own: { kind: 'own' },
    ...Object.fromEntries(others.map(({ s }) => [s.id, { kind: 'spot', id: s.id }])),
  }
  return (
    <select
      className="move"
      value=""
      title={t(
        'Move this line to the draft line, a spot of its own, or another spot',
        'Diese Line zum Entwurf machen, in einen eigenen oder in einen anderen Spot verschieben',
      )}
      onChange={(e) => {
        const to = targets[e.target.value]
        if (to) spots.moveLine(from.id, index, to)
      }}
    >
      <option value="" disabled>{t('move', 'verschieben')}</option>
      <option value="draft" disabled={!!spots.lib.draft}>
        {spots.lib.draft
          ? t('to the draft line (save or discard yours first)', 'zum Entwurf (erst deinen speichern oder verwerfen)')
          : t('to the draft line', 'zum Entwurf')}
      </option>
      {from.lines.length > 1 && <option value="own">{t('to a spot of its own', 'in einen eigenen Spot')}</option>}
      {others.map(({ s, metres }) => (
        <option key={s.id} value={s.id}>
          {t('to', 'nach')} {spotTitle(s)}{s.secret ? t(' (secret)', ' (geheim)') : ''} · {km(metres)}
        </option>
      ))}
    </select>
  )
}

const SecretTag = () => <span className="secret">{t('secret', 'geheim')}</span>

export function download(text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }))
  const a = document.createElement('a')
  a.href = url
  a.download = `highlines-${new Date().toISOString().slice(0, 10)}.json`
  a.click()
  URL.revokeObjectURL(url)
}

/** A password field with its button, for every place that asks for one. */
function PasswordForm({ label, action, onSubmit, repeat, children }: {
  label: string
  action: string
  /** Resolves to an error to show, or null when done. */
  onSubmit: (password: string) => Promise<string | null>
  /** Asks twice, for a new password. */
  repeat?: boolean
  children?: ReactNode
}) {
  const [password, setPassword] = useState('')
  const [again, setAgain] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const submit = async () => {
    if (!password) return setError(t('enter a password', 'gib ein Passwort ein'))
    if (repeat && password !== again) return setError(t('the two do not match', 'die beiden stimmen nicht überein'))
    setBusy(true)
    setError(await onSubmit(password))
    setBusy(false)
  }
  return (
    <form className="pwform" onSubmit={(e) => { e.preventDefault(); void submit() }}>
      <label>
        {label}
        <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoFocus />
      </label>
      {repeat && (
        <label>
          {t('Again', 'Noch einmal')}
          <input type="password" value={again} onChange={(e) => setAgain(e.target.value)} />
        </label>
      )}
      <div className="row">
        <button className="primary" type="submit" disabled={busy}>{busy ? '…' : action}</button>
        {children}
      </div>
      {error && <span className="sub bad">{error}</span>}
    </form>
  )
}

const importNote = (r: Exclude<Imported, 'password' | 'wrong password'>) =>
  [
    r.added
      ? t(`${r.added} spot${r.added === 1 ? '' : 's'} added`, `${r.added} Spot${r.added === 1 ? '' : 's'} hinzugefügt`)
      : t('nothing new in that file', 'nichts Neues in dieser Datei'),
    r.skipped
      ? t(
          `${r.skipped} secret skipped: show secret spots and import again`,
          `${r.skipped} geheime übersprungen: geheime Spots zeigen und noch einmal importieren`,
        )
      : '',
  ].filter(Boolean).join('; ')

const linkTo = (s: Spot) => `${location.origin}${location.pathname}#${spotHash(s)}`

export function SpotsPanel({ spots, fullView, line, lineUrl, centre, arrived, saving, onSaving, onLit, onFocus, onBack, onClose }: {
  spots: Spots
  /** The button that shows the open line or spot in 3D. */
  fullView: ReactNode
  /** A link to the open line, which the address bar does not carry while it is a secret one. */
  lineUrl: () => string
  /** The planner's line, which is what gets saved. */
  line: LineSpec
  /** Where the map is looking, to sort the list by. */
  centre: LatLon | null
  /** Lines from the old address to import, as if they had been chosen as a file. */
  arrived: ExportFile | null
  saving: boolean
  onSaving: (on: boolean) => void
  onLit: (lit: Lit | null) => void
  onFocus: (spot: Spot) => void
  /** Out of the open spot, to the list. */
  onBack: () => void
  onClose: (() => void) | null
}) {
  const [note, setNote] = useState<string | null>(null)
  /** What the foot of the list is asking about, if anything. */
  const [pane, setPane] = useState<null | 'export' | 'password' | { file: ExportFile }>(null)
  const [withSecret, setWithSecret] = useState(false)
  const [encrypted, setEncrypted] = useState(true)
  const { secrets } = spots
  useEffect(() => {
    if (!secrets.shown) setPane((p) => (p === 'password' || p === 'export' ? null : p))
  }, [secrets.shown])
  const file = useRef<HTMLInputElement>(null)
  const { lib, open, holding } = spots
  const spot = open.kind === 'public' ? null : spots.spot
  useEffect(() => () => onLit(null), [onLit])

  const sorted = spotsInOrder(lib.spots).map((s) => ({ s, metres: centre ? spanGeometry(centre, centreOf(s)).length : null }))

  const exportNow = async (secret: boolean) => {
    download(await spots.exportFile({ secret, encrypted }))
    setPane(null)
  }
  /** Imports, or asks for the file's password first; the error to show, if any. */
  const take = async (file: ExportFile, password: string | 'skip' | null): Promise<string | null> => {
    const r = await spots.importFile(file, password)
    if (r === 'password') {
      setPane({ file })
      return null
    }
    if (r === 'wrong password') return wrongPassword()
    setPane(null)
    setNote(importNote(r))
    return null
  }
  useEffect(() => {
    if (arrived) void take(arrived, null)
  }, [arrived])
  const upload = async (f: File) => {
    try {
      await take(parseExport(await f.text()), null)
    } catch (e: unknown) {
      setNote(`${t('could not import', 'Import fehlgeschlagen')}: ${failureText(e)}`)
    }
  }

  const head = (title: string, back?: () => void, tag?: string) => (
    <PanelHead title={title} back={back && { go: back, disabled: holding }} tag={tag} onClose={onClose} />
  )

  if (saving && line.a && line.b && (open.kind === 'draft' || open.kind === 'found')) {
    return (
      <aside className="spots">
        {head(t('Save line', 'Line speichern'))}
        <SaveSheet spots={spots} line={{ ...line, a: line.a, b: line.b }} onDone={() => onSaving(false)} />
      </aside>
    )
  }

  if (!spot) {
    const row = (key: string, title: string, sub: ReactNode, active: boolean, onOpen: () => void, lit: Lit, secret = false) => (
      <SpotRow key={key} {...{ title, sub, active, secret, lit, onLit, onOpen }} />
    )
    return (
      <aside className="spots">
        {head(t('My lines', 'Meine Lines'))}
        <ul className="spotlist">
          {spots.shared && row('shared', spotTitle(spots.shared), <><span className="unsaved">{t('shared', 'geteilt')}</span> · {spotSize(spots.shared)}</>,
            false, () => { spots.openShared(null); onFocus(spots.shared!) }, { spot: 'shared', line: null })}
          {lib.draft && row('draft', lineTitle(lib.draft), <span className="draft">{t('draft', 'Entwurf')}</span>,
            open.kind === 'draft', open.kind === 'draft' ? spots.leaveSpot : spots.openDraft, { spot: 'draft', line: null })}
          {sorted.map(({ s, metres }) => row(
            s.id,
            spotTitle(s),
            <>
              {s.secret && <><SecretTag /> · </>}
              {spotSize(s)}
              {metres !== null && ` · ${away(metres)}`}
            </>,
            false,
            () => { spots.openSpot(s.id, null); onFocus(s) },
            { spot: s.id, line: null },
            s.secret,
          ))}
        </ul>
        {!lib.spots.length && !lib.draft && (
          <p className="note">{t('Nothing kept yet. Pick or plan a line, then save it from its panel.', 'Noch nichts gespeichert. Wähl oder plane eine Line und speichere sie in ihrem Fenster.')}</p>
        )}
        {pane === 'export' && (
          <div className="pane">
            <label className="check">
              <input type="checkbox" checked={withSecret} onChange={(e) => setWithSecret(e.target.checked)} />
              {t('Include secret spots', 'Geheime Spots mitnehmen')}
            </label>
            {withSecret && secrets.locked && (
              <label className="check">
                <input type="checkbox" checked={encrypted} onChange={(e) => setEncrypted(e.target.checked)} />
                {t('Encrypted with your password', 'Mit deinem Passwort verschlüsselt')}
              </label>
            )}
            {withSecret && !(secrets.locked && encrypted) && (
              <p className="note bad">{t('Anyone who gets this file can read the secret spots in it.', 'Wer diese Datei bekommt, kann die geheimen Spots darin lesen.')}</p>
            )}
            <div className="row">
              <button className="primary" onClick={() => void exportNow(withSecret)}>{t('Download', 'Herunterladen')}</button>
              <button onClick={() => setPane(null)}>{cancel()}</button>
            </div>
          </div>
        )}
        {pane === 'password' && (secrets.locked ? (
          <div className="pane">
            <p className="note">{t('Secret spots are encrypted on this device. Removing the password stores them readable again.', 'Geheime Spots sind auf diesem Gerät verschlüsselt. Ohne Passwort werden sie wieder lesbar gespeichert.')}</p>
            <PasswordForm
              label={t('Password', 'Passwort')}
              action={t('Remove password', 'Passwort entfernen')}
              onSubmit={async (p) => ((await secrets.removePassword(p)) ? (setPane(null), null) : wrongPassword())}
            >
              <button type="button" onClick={() => setPane(null)}>{cancel()}</button>
            </PasswordForm>
          </div>
        ) : (
          <div className="pane">
            <p className="note">
              {t(
                <>
                  Encrypts the secret spots on this device, and asks for the password every time they are shown.
                  <b> A forgotten password cannot be recovered, and the secret spots are then lost.</b>
                </>,
                <>
                  Verschlüsselt die geheimen Spots auf diesem Gerät und fragt jedes Mal nach dem Passwort, wenn sie gezeigt werden sollen.
                  <b> Ein vergessenes Passwort lässt sich nicht wiederherstellen, die geheimen Spots sind dann verloren.</b>
                </>,
              )}
            </p>
            <PasswordForm
              label={t('New password', 'Neues Passwort')}
              action={t('Set password', 'Passwort setzen')}
              repeat
              onSubmit={async (p) => (await secrets.setPassword(p), setPane(null), null)}
            >
              <button type="button" onClick={() => setPane(null)}>{cancel()}</button>
            </PasswordForm>
          </div>
        ))}
        {pane !== null && typeof pane === 'object' && pane.file.sealed && (
          <div className="pane">
            <p className="note">
              {t(
                <>
                  This file holds {pane.file.sealed.spots.length} encrypted secret spot{pane.file.sealed.spots.length === 1 ? '' : 's'},
                  under the password of the device it was exported from.
                </>,
                <>
                  Diese Datei enthält {pane.file.sealed.spots.length} {pane.file.sealed.spots.length === 1 ? 'verschlüsselten geheimen Spot' : 'verschlüsselte geheime Spots'}.
                  Es gilt das Passwort des Geräts, von dem sie exportiert wurde.
                </>,
              )}
            </p>
            <PasswordForm label={t('Its password', 'Passwort der Datei')} action={t('Import', 'Importieren')} onSubmit={(p) => take(pane.file, p)}>
              <button type="button" onClick={() => void take(pane.file, 'skip')}>{t('Without them', 'Ohne sie')}</button>
            </PasswordForm>
          </div>
        )}
        <div className="spotsfoot">
          <button
            onClick={() => (secrets.any ? setPane(pane === 'export' ? null : 'export') : void exportNow(false))}
            disabled={!lib.spots.length}
            title={t('Download the saved spots as a file', 'Die gespeicherten Spots als Datei herunterladen')}
          >
            {t('Export', 'Exportieren')}
          </button>
          <button onClick={() => file.current?.click()} title={t('Add the spots from an exported file; nothing here is overwritten', 'Die Spots aus einer exportierten Datei hinzufügen; hier wird nichts überschrieben')}>{t('Import', 'Importieren')}</button>
          {secrets.shown && (
            <button onClick={() => setPane(pane === 'password' ? null : 'password')} title={t('Encrypt the secret spots on this device', 'Die geheimen Spots auf diesem Gerät verschlüsseln')}>
              {secrets.locked ? t('Password…', 'Passwort …') : t('Set password…', 'Passwort setzen …')}
            </button>
          )}
          <input
            ref={file}
            type="file"
            accept="application/json,.json"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0]
              e.target.value = ''
              if (f) void upload(f)
            }}
          />
          {note && <span className="sub">{note}</span>}
        </div>
      </aside>
    )
  }

  const isShared = open.kind === 'shared'
  const at = open.kind === 'spot' || open.kind === 'shared' ? open.line : null
  const active = spots.active
  return (
    <aside className="spots">
      {head(spotTitle(spot), onBack, isShared ? t('shared, not saved', 'geteilt, nicht gespeichert') : undefined)}
      {!isShared && (
        <label className="spotname">
          Spot
          <Grow value={spot.name} onChange={(v) => spots.renameSpot(spot.id, v)} placeholder={t('Name of this spot', 'Name dieses Spots')} />
        </label>
      )}
      <LineList
        lines={spot.lines}
        at={at}
        holding={holding}
        litAs={isShared ? 'shared' : spot.id}
        onLit={onLit}
        onOpen={(i) => (isShared ? spots.openShared(i) : spots.openSpot(spot.id, i))}
        onClose={spots.close}
      >
        {(i) => !isShared && !holding && (
          <>
            <MoveTo spots={spots} from={spot} index={i} />
            <Confirm label="&times;" sure={t('delete', 'löschen')} onConfirm={() => spots.removeLine(spot.id, i)} />
          </>
        )}
      </LineList>
      {!isShared && (
        <label className="check" title={secrets.shown ? undefined : showSecretFirst()}>
          <input
            type="checkbox"
            checked={spot.secret}
            disabled={!secrets.shown}
            onChange={(e) => spots.setSecret(spot.id, e.target.checked)}
          />
          {t('Secret spot', 'Geheimer Spot')}{' '}
          <span className="sub">{t('— hidden unless secret spots are shown', '– nur zu sehen, wenn geheime Spots gezeigt werden')}</span>
        </label>
      )}
      {active && !isShared && spot.lines.length > 1 && (
        <label className="linename">
          Line
          <Grow
            value={active.name}
            onChange={spots.renameActive}
            placeholder={defaultLineName(active.a, active.b)}
          />
        </label>
      )}
      {isShared ? (
        <div className="row">
          <button className="primary" onClick={spots.saveCopy}>{t('Save spot', 'Spot speichern')}</button>
          {fullView}
          <button onClick={spots.dismissShared}>{t('Dismiss', 'Verwerfen')}</button>
        </div>
      ) : (
        <>
          <div className="row">
            <button onClick={spots.undo} disabled={!spots.canUndo} title={t('Undo (Ctrl+Z)', 'Rückgängig (Strg+Z)')}>{t('undo', 'rückgängig')}</button>
            <button onClick={spots.redo} disabled={!spots.canRedo} title={t('Redo (Ctrl+Shift+Z)', 'Wiederholen (Strg+Umschalt+Z)')}>{t('redo', 'wiederholen')}</button>
          </div>
          <div className="row">
            {active && (
              <ShareButton label={t('share line', 'Line teilen')} title={t('Send a link to this line, with its name and notes', 'Einen Link zu dieser Line schicken, mit Name und Notizen')} url={lineUrl} secret={spot.secret} />
            )}
            {spot.lines.length > 1 && (
              <ShareButton label={t('share spot', 'Spot teilen')} title={t('Send a link to all lines of this spot', 'Einen Link zu allen Lines dieses Spots schicken')} url={() => linkTo(spot)} secret={spot.secret} />
            )}
          </div>
          <div className="row">
            {fullView}
            <Confirm label={t('Delete spot', 'Spot löschen')} sure={t('delete for good', 'endgültig löschen')} onConfirm={() => spots.removeSpot(spot.id)} />
          </div>
        </>
      )}
    </aside>
  )
}
