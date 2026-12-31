import { useEffect, useState } from 'react'
import { t } from './i18n.js'
import type { Spots } from './useSpots.js'

/**
 * Shows or hides the secret spots, from the top bar, and `h` hides them from anywhere.
 *
 * Hiding is one click or one key and never asks anything, because it is what someone does when a
 * person walks up or a screen share starts. Showing asks for the password when one is set.
 */
export function SecretToggle({ secrets, className }: { secrets: Spots['secrets']; className: string }) {
  const [asking, setAsking] = useState(false)
  const [password, setPassword] = useState('')
  const [wrong, setWrong] = useState(false)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'h' || e.metaKey || e.ctrlKey || e.altKey) return
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return
      secrets.hide()
      setAsking(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [secrets.hide])

  const click = () => {
    if (secrets.shown) return secrets.hide()
    if (!secrets.locked) return void secrets.reveal('')
    setAsking(!asking)
    setWrong(false)
  }
  const unlock = async () => {
    setBusy(true)
    const ok = await secrets.reveal(password)
    setBusy(false)
    setWrong(!ok)
    if (!ok) return
    setAsking(false)
    setPassword('')
  }

  return (
    <span className="secretwrap">
      <button
        className={className}
        data-active={secrets.shown || undefined}
        onClick={click}
        title={secrets.shown ? t('Hide the secret spots (h)', 'Geheime Spots ausblenden (h)') : t('Show the secret spots', 'Geheime Spots zeigen')}
      >
        {secrets.shown ? t('hide secret', 'geheime ausblenden') : t('secret', 'geheim')}
      </button>
      {asking && (
        <form className="unlock" onSubmit={(e) => { e.preventDefault(); void unlock() }}>
          <input
            type="password"
            placeholder={t('Password', 'Passwort')}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            onKeyDown={(e) => e.key === 'Escape' && setAsking(false)}
            autoFocus
          />
          <button type="submit" disabled={busy}>{busy ? '…' : t('show', 'zeigen')}</button>
          {wrong && <span className="bad">{t('wrong password', 'falsches Passwort')}</span>}
        </form>
      )}
    </span>
  )
}
