import { useEffect, useMemo, useState } from 'react'
import { CHUNK_M, chunkBounds, chunkName, chunksOver, parseChunk } from '../pipeline/chunks.js'
import { fromRow, type FoundLine, type LinesIndex } from '../shared/foundLines.js'
import { utmBounds } from '../shared/geo.js'
import { fromColumns, type OverviewLine, type SquareOverviews } from '../shared/overview.js'
import { linesUrl } from './hosts.js'
import type { Bbox } from './inView.js'
import { LINES_FROM } from './mapStyle.js'
import { report } from './report.js'

/** Metres loaded around the view: a line reaches 500 m out of its square, and a short pan costs nothing. */
const MARGIN = CHUNK_M / 4

async function load<T>(path: string): Promise<T> {
  const res = await fetch(linesUrl(path))
  if (!res.ok) throw new Error(`${path}: HTTP ${res.status}`)
  return (await res.json()) as T
}

const squares = new Map<string, Promise<FoundLine[]>>()

function square(path: string): Promise<FoundLine[]> {
  const known = squares.get(path)
  if (known) return known
  const loading = load<number[][]>(path).then((rows) => rows.map(fromRow))
  squares.set(path, loading)
  loading.catch(() => squares.delete(path))
  return loading
}

/** The 8 km squares a view shows something of. */
export function squaresInView([south, west, north, east]: Bbox, margin = 0): string[] {
  const { minE, minN, maxE, maxN } = utmBounds({ south, west, north, east })
  return chunksOver({ minE: minE - margin, minN: minN - margin, maxE: maxE + margin, maxN: maxN + margin }).map(chunkName)
}

export interface Nationwide {
  index: LinesIndex | null
  /** Every line there is, roughly, by square. */
  overview: Map<string, OverviewLine[]> | null
  /** The lines around the view, none while it is too far out to draw any. */
  lines: FoundLine[]
  loading: boolean
  error: unknown
}

/** What the nationwide search found, a view at a time, without the squares in `hidden`. */
export function useNationwide(
  enabled: boolean,
  view: Bbox | null,
  zoom: number,
  hidden: ReadonlySet<string> | null,
): Nationwide {
  const [index, setIndex] = useState<LinesIndex | null>(null)
  const [overview, setOverview] = useState<Nationwide['overview']>(null)
  const [held, setHeld] = useState<{ key: string; lines: FoundLine[] }>({ key: '', lines: [] })
  const [error, setError] = useState<unknown>(null)

  useEffect(() => {
    if (!enabled) return
    const failed = (e: unknown) => {
      report('loading what the nationwide search found', e)
      setError(e)
    }
    load<LinesIndex>('index.json')
      .then(async (found) => {
        setIndex(found)
        const columns = await load<SquareOverviews>(`${found.version}/overview.json`)
        setOverview(new Map(Object.entries(columns).map(([name, c]) => [name, fromColumns(c, chunkBounds(parseChunk(name)))])))
      })
      .catch(failed)
  }, [enabled])

  const key = useMemo(() => {
    if (!index || !hidden || !view || zoom < LINES_FROM) return ''
    return squaresInView(view, MARGIN)
      .filter((name) => index.squares[name] && !hidden.has(name))
      .map((name) => `${index.version}/${name}.json`)
      .join()
  }, [index, hidden, view, zoom])

  useEffect(() => {
    if (!key) return setHeld({ key, lines: [] })
    let stale = false
    void Promise.allSettled(key.split(',').map(square)).then((results) => {
      if (stale) return
      const failure = results.find((r) => r.status === 'rejected')
      if (failure) report('loading found lines around the view', failure.reason)
      setError(failure?.reason ?? null)
      setHeld({ key, lines: results.flatMap((r) => (r.status === 'fulfilled' ? r.value : [])) })
    })
    return () => {
      stale = true
    }
  }, [key])

  return { index, overview, lines: held.lines, loading: enabled && !error && (!index || held.key !== key), error }
}
