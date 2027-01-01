import { useEffect, useMemo, useState } from 'react'
import { CHUNK_M, chunkBounds, chunkName, chunksOver, parseChunk } from '../pipeline/chunks.js'
import { fromRow, type FoundLine, type LinesIndex } from '../shared/foundLines.js'
import { utmBounds } from '../shared/geo.js'
import { allLinesFile, FEW_LINES, fromColumns, type OverviewLine, type SquareOverviews } from '../shared/overview.js'
import { DEV_MODE } from './devMode.js'
import { linesUrl } from './hosts.js'
import type { Bbox } from './inView.js'
import { ALL_HEAT_FROM, HEAT_UNTIL, LINES_FROM } from './mapStyle.js'
import { report } from './report.js'
import { ask } from './servers.js'

/** Metres loaded around the view: a line reaches 500 m out of its square, and a short pan costs nothing. */
const MARGIN = CHUNK_M / 4

async function load<T>(path: string): Promise<T> {
  return (await (await ask(linesUrl(path))).json()) as T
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

interface Found {
  index: LinesIndex | null
  /** The lines there are, roughly, by square: every one around a view close enough, elsewhere a few. */
  overview: Overview | null
  /** The lines around the view, none while it is too far out to draw any. */
  lines: FoundLine[]
  loading: boolean
  error: unknown
  retry: () => void
}

export interface Nationwide extends Pick<Found, 'lines' | 'loading' | 'error' | 'retry'> {
  /** How many lines there are, and where the filters end. Null until known. */
  all: Pick<LinesIndex, 'ranges'> & { count: number } | null
  overview: OverviewLine[] | null
}

/** What the search found, a view at a time, in developer mode in other countries too. */
export function useNationwide(enabled: boolean, view: Bbox | null, zoom: number): Nationwide {
  const germany = useFound('', enabled, view, zoom)
  const abroad = useFound('abroad/', enabled && DEV_MODE, view, zoom)
  return useMemo(() => {
    const both = [germany, abroad]
    const indexes = both.flatMap((f) => f.index ?? [])
    const most = (of: keyof LinesIndex['ranges']) => Math.max(...indexes.map((i) => i.ranges[of]))
    return {
      all: germany.index && {
        count: indexes.flatMap((i) => Object.values(i.squares)).reduce((sum, n) => sum + n, 0),
        ranges: { score: most('score'), length: most('length'), exposure: most('exposure') },
      },
      overview: germany.overview && both.flatMap((f) => [...(f.overview?.values() ?? [])].flat()),
      lines: both.flatMap((f) => f.lines),
      loading: both.some((f) => f.loading),
      error: germany.error ?? abroad.error,
      retry: () => both.forEach((f) => f.error !== null && f.retry()),
    }
  }, [germany, abroad])
}

/** One search's lines, `folder` being where under /lines/ they are published. */
function useFound(folder: string, enabled: boolean, view: Bbox | null, zoom: number): Found {
  const [index, setIndex] = useState<LinesIndex | null>(null)
  const [few, setFew] = useState<Overview | null>(null)
  const [all, setAll] = useState<Overview | null>(null)
  const [held, setHeld] = useState<{ key: string; lines: FoundLine[] }>({ key: '', lines: [] })
  const [error, setError] = useState<unknown>(null)
  const [attempt, setAttempt] = useState(0)
  const retry = () => {
    setError(null)
    setAttempt((n) => n + 1)
  }

  useEffect(() => {
    if (!enabled || few) return
    const failed = (e: unknown) => {
      report('loading what the nationwide search found', e)
      setError(e)
    }
    load<LinesIndex>(`${folder}index.json`)
      .then(async (found) => {
        setIndex(found)
        setFew(await overviewFile(`${folder}${found.version}/${FEW_LINES}`))
      })
      .catch(failed)
  }, [enabled, attempt])

  const heatKey = useMemo(() => {
    if (!enabled || !index || !view || zoom < ALL_HEAT_FROM || zoom >= HEAT_UNTIL) return ''
    const files = squaresInView(view, MARGIN).filter((name) => index.squares[name]).map(allLinesFile)
    return [...new Set(files)].map((file) => `${folder}${index.version}/${file}`).join()
  }, [enabled, index, view, zoom])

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

  const overview = useMemo(() => (enabled && few ? new Map([...few, ...(all ?? [])]) : null), [enabled, few, all])

  const key = useMemo(() => {
    if (!enabled || !index || !view || zoom < LINES_FROM) return ''
    return squaresInView(view, MARGIN)
      .filter((name) => index.squares[name])
      .map((name) => `${folder}${index.version}/${name}.json`)
      .join()
  }, [enabled, index, view, zoom])

  useEffect(() => {
    if (!key) return setHeld({ key, lines: [] })
    let stale = false
    void Promise.allSettled(key.split(',').map(square)).then((results) => {
      if (stale) return
      const failure = results.find((r) => r.status === 'rejected')
      if (failure) report('loading potential lines around the view', failure.reason)
      setError(failure?.reason ?? null)
      setHeld({ key, lines: results.flatMap((r) => (r.status === 'fulfilled' ? r.value : [])) })
    })
    return () => {
      stale = true
    }
  }, [key, attempt])

  const loading = enabled && !error && (!index || held.key !== key)
  return useMemo(() => ({ index, overview, lines: held.lines, loading, error, retry }), [index, overview, held, loading, error])
}
