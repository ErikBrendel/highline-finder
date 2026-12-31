import { useEffect, useRef, useState } from 'react'
import { parseCoordinates, searchPlaces, type Place } from './geocode.js'
import { t } from './i18n.js'

const PAUSE_MS = 300
const MIN_LETTERS = 3

type Answer = { places: Place[] } | { failed: true }

/** Takes the map to a place by name, or to pasted coordinates. */
export function PlaceSearch({ onPick }: { onPick: (place: Place) => void }) {
  const [text, setText] = useState('')
  const [answer, setAnswer] = useState<Answer | null>(null)
  /** Enter pressed before the answer came: the first place is taken as soon as there is one. */
  const [eager, setEager] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const asked = text.trim().length >= MIN_LETTERS

  useEffect(() => {
    if (!asked) return
    const request = new AbortController()
    const timer = setTimeout(
      async () => {
        try {
          const places = await searchPlaces(text, request.signal)
          if (!request.signal.aborted) setAnswer({ places })
        } catch (e: unknown) {
          if (request.signal.aborted) return
          console.warn('[highline] place search:', e)
          setAnswer({ failed: true })
        }
      },
      parseCoordinates(text) ? 0 : PAUSE_MS,
    )
    return () => {
      clearTimeout(timer)
      request.abort()
    }
  }, [text])

  const type = (next: string) => {
    setText(next)
    setAnswer(null)
    setEager(false)
  }
  const pick = (place: Place) => {
    type('')
    // Puts a phone's keyboard away, which would otherwise cover the place just asked for.
    input.current?.blur()
    onPick(place)
  }
  const places = answer && 'places' in answer ? answer.places : []
  useEffect(() => {
    if (eager && places.length) pick(places[0])
  }, [eager, answer])

  return (
    <form
      className="placesearch"
      role="search"
      onSubmit={(e) => {
        e.preventDefault()
        setEager(true)
      }}
      onKeyDown={(e) => {
        if (e.key !== 'Escape') return
        e.stopPropagation()
        type('')
      }}
    >
      <input
        ref={input}
        type="search"
        enterKeyHint="search"
        autoComplete="off"
        value={text}
        placeholder={t('Find a place, or paste coordinates', 'Ort oder Koordinaten suchen')}
        aria-label={t('Find a place', 'Ort suchen')}
        onChange={(e) => type(e.target.value)}
      />
      {asked && (
        <div className="found" aria-live="polite">
          {places.map((p) => (
            <button key={`${p.name}|${p.detail}`} type="button" onClick={() => pick(p)}>
              {p.name}
              <span>{p.detail}</span>
            </button>
          ))}
          {!answer && <p>{t('Searching…', 'Suche läuft …')}</p>}
          {answer && 'failed' in answer && <p>{t('The place search did not answer. Try again in a moment.', 'Die Ortssuche hat nicht geantwortet. Versuch es gleich noch einmal.')}</p>}
          {answer && 'places' in answer && !places.length && <p>{t('No place of that name in Germany.', 'Kein Ort mit diesem Namen in Deutschland.')}</p>}
        </div>
      )}
    </form>
  )
}
