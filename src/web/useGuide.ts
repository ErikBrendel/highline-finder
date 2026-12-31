import { useState } from 'react'
import { report } from './report.js'
import { useRemembered } from './remembered.js'

const REOPEN = 'highline-finder.guide-reopen'

/** Has the guide open again after the next load of the page, once: it is where the language is switched, which reloads. */
export function reopenGuideOnce(): void {
  try {
    sessionStorage.setItem(REOPEN, '1')
  } catch (e) {
    report('remembering to reopen the guide', e)
  }
}

function takeReopen(): boolean {
  try {
    const held = sessionStorage.getItem(REOPEN) !== null
    sessionStorage.removeItem(REOPEN)
    return held
  } catch (e) {
    report('reading whether to reopen the guide', e)
    return false
  }
}

/**
 * Whether the guide is showing. It opens by itself once, and only over the map: someone who followed
 * a link to a line came to see that line, and its panel says itself what the line is worth.
 *
 * Only "has this been seen" outlives the page. Whether it is open right now does not: it used to,
 * and that made a reload reopen a panel the reader had left open behind a line they wanted to look
 * at. Seen is a fact about the reader, open is a fact about this second.
 */
export function useGuide(atMap: boolean): { open: boolean; show: () => void; close: () => void } {
  const [seen, setSeen] = useRemembered('highline-finder.guide-seen.map', false)
  const [asked, setAsked] = useState(takeReopen)
  return {
    open: asked || (!seen && atMap),
    show: () => setAsked(true),
    close: () => {
      setAsked(false)
      setSeen(true)
    },
  }
}
