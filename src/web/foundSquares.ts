import { useEffect, useMemo, useState } from 'react'
import { CHUNK_M, chunkBounds, chunkName, chunksOver, parseChunk } from '../pipeline/chunks.js'
import { fromRow, type FoundLine, type LinesIndex } from '../shared/foundLines.js'
import { utmBounds } from '../shared/geo.js'
import { allLinesFile, FEW_LINES, fromColumns, type OverviewLine, type SquareOverviews } from '../shared/overview.js'
import { linesUrl } from './hosts.js'
import type { Bbox } from './inView.js'
import { ALL_HEAT_FROM, HEAT_UNTIL, LINES_FROM } from './mapStyle.js'
import { report } from './report.js'

/** Metres loaded around the view: a line reaches 500 m out of its square, and a short pan costs nothing. */
const MARGIN = CHUNK_M / 4

async function load<T>(path: string): Promise<T> {
  const res = await fetch(linesUrl(path))
  if (!res.ok) throw new Error(`${path}: HTTP ${res.status}`)
  return (await res.json()) as T
}

/** Loads each path once, and again only if it failed. */
function loadedOnce<Raw, T>(read: (raw: Raw) => T): (path: string) => Promise<T> {
  const known = new Map<string, Promise<T>>()
  return (path) => {
    const loading = known.get(path) ?? load<Raw>(path).then(read)
    if (!known.has(path)) loading.catch(() => known.delete(path))
    known.set(path, loading)
    return loading
  }
}

type Overview = Map<string, OverviewLine[]>

const square = loadedOnce((rows: number[][]) => rows.map(fromRow))
const overviewFile = loadedOnce(
  (held: SquareOverviews): Overview =>
    new Map(Object.entries(held).map(([name, c]) => [name, fromColumns(c, chunkBounds(parseChunk(name)))])),
)

/** The 8 km squares a view shows something of. */
export function squaresInView([south, west, north, east]: Bbox, margin = 0): string[] {
  const { minE, minN, maxE, maxN } = utmBounds({ south, west, north, east })
  return chunksOver({ minE: minE - margin, minN: minN - margin, maxE: maxE + margin, maxN: maxN + margin }).map(chunkName)
}

export interface Nationwide {
  index: LinesIndex | null
  /** The lines there are, roughly, by square: every one around a view close enough, elsewhere a few. */
  overview: Overview | null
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
  const [few, setFew] = useState<Overview | null>(null)
  const [all, setAll] = useState<Overview | null>(null)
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
        setFew(await overviewFile(`${found.version}/${FEW_LINES}`))
      })
      .catch(failed)
  }, [enabled])

  const heatKey = useMemo(() => {
    if (!index || !view || zoom < ALL_HEAT_FROM || zoom >= HEAT_UNTIL) return ''
    const files = squaresInView(view, MARGIN).filter((name) => index.squares[name]).map(allLinesFile)
    return [...new Set(files)].map((file) => `${index.version}/${file}`).join()
  }, [index, view, zoom])

  useEffect(() => {
    if (!heatKey) return setAll(null)
    let stale = false
    void Promise.allSettled(heatKey.split(',').map(overviewFile)).then((results) => {
      if (stale) return
      const failure = results.find((r) => r.status === 'rejected')
      if (failure) report('loading the heat around the view', failure.reason)
      setAll(new Map(results.flatMap((r) => (r.status === 'fulfilled' ? [...r.value] : []))))
    })
    return () => {
      stale = true
    }
  }, [heatKey])

  const overview = useMemo(() => few && new Map([...few, ...(all ?? [])]), [few, all])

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
