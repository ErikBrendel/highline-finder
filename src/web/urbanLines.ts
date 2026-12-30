import { useEffect, useMemo, useState } from 'react'
import { fromRow, type FoundLine } from '../shared/foundLines.js'
import { toUtm33 } from '../shared/geo.js'
import { overviewOf } from '../shared/overview.js'
import { report } from './report.js'

const utm = ({ lat, lon }: { lat: number; lon: number }) => {
  const [e, n] = toUtm33(lat, lon)
  return { e, n }
}

/**
 * The lines with an end on a roof, for developer mode.
 *
 * A fixed file: they come from the first search, which covered a few rectangles in Brandenburg and
 * is gone since. The nationwide search does not use roofs as anchors.
 */
export function useUrbanLines(enabled: boolean) {
  const [lines, setLines] = useState<FoundLine[]>([])

  useEffect(() => {
    if (!enabled) return
    fetch(`${import.meta.env.BASE_URL}urban.json`)
      .then((r) => (r.ok ? (r.json() as Promise<number[][]>) : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then((rows) => setLines(rows.map(fromRow)))
      .catch((e: unknown) => report('loading the urban lines', e))
  }, [enabled])

  const overview = useMemo(
    () => lines.map((l) => overviewOf({ ...l, a: utm(l.a), b: utm(l.b) })),
    [lines],
  )
  return useMemo(() => ({ lines, overview }), [lines, overview])
}
