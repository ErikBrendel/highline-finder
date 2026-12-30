import { useState } from 'react'
import { useRemembered } from './remembered.js'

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
  const [asked, setAsked] = useState(false)
  return {
    open: asked || (!seen && atMap),
    show: () => setAsked(true),
    close: () => {
      setAsked(false)
      setSeen(true)
    },
  }
}
