import { useEffect, useRef, useState } from 'react'
import { t } from './i18n.js'

/**
 * Hands over the address bar: the native share sheet on a touch device, the clipboard everywhere
 * else.
 *
 * Sharing is the URL rather than an export because the URL already is the share format: the
 * viewport, the open line, the sag, the filters and whether it is full screen are all in it, and
 * `urlState` writes only what the sharer actually changed. What this replaces is selecting a URL by
 * hand -- which on the phone, in the chat app, is where most links to this thing start.
 */

const words = () => ({
  copied: t('copied', 'kopiert'),
  failed: t('copy failed', 'Kopieren fehlgeschlagen'),
  asking: t('secret! share?', 'geheim! teilen?'),
})

// The sheet is the better path only where the targets are chat apps and the alternative is copy,
// switch app, paste. Desktop Chrome and Safari also offer `share`, but there it opens a Mail and
// AirDrop sheet in front of someone who was most likely about to paste into something already open.
// So this asks about the input device rather than about the API or the user agent string.
const wantsSheet = () =>
  typeof navigator.share === 'function' && matchMedia('(pointer: coarse)').matches

export function ShareButton({
  className,
  label = t('share', 'teilen'),
  title = t('Send a link to exactly this view', 'Einen Link zu genau dieser Ansicht schicken'),
  url = () => location.href,
  secret = false,
}: {
  className?: string
  label?: string
  title?: string
  url?: () => string
  /** A link to a secret spot: the first click only asks, because the link carries exact anchors. */
  secret?: boolean
}) {
  const [state, setState] = useState<keyof ReturnType<typeof words> | 'idle'>('idle')
  // Cleared on unmount, so a timer that outlives the button does not set state on nothing.
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])

  const say = (word: typeof state) => {
    setState(word)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setState('idle'), 2000)
  }

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url())
      say('copied')
    } catch (e: unknown) {
      // A refused clipboard needs no toast -- the button is already saying it in the one place the
      // person is looking. It happens on a page served over plain http from anything but localhost.
      console.warn('[highline] copying the link:', e)
      say('failed')
    }
  }

  const share = async () => {
    if (!wantsSheet()) return copy()
    try {
      await navigator.share({ url: url() })
      // The sheet was the feedback, and nothing went to the clipboard, so the label stays put.
    } catch (e: unknown) {
      // Dismissing the sheet is a decision, not a failure, and must not read as one.
      if (e instanceof DOMException && e.name === 'AbortError') return
      console.warn('[highline] sharing the link:', e)
      await copy()
    }
  }

  return (
    <button
      className={className}
      onClick={() => (secret && state !== 'asking' ? say('asking') : void share())}
      title={
        secret
          ? t(
              'This is a secret spot: the link carries its exact anchors. Click again to share it.',
              'Das ist ein geheimer Spot: Der Link enthält die genauen Anker. Zum Teilen noch einmal klicken.',
            )
          : title
      }
      data-state={state}
    >
      {state === 'idle' ? label : words()[state]}
    </button>
  )
}
