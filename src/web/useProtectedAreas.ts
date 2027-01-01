import { useEffect, useMemo, useState } from 'react'
import { utmBounds } from '../shared/geo.js'
import { areasUnder, protectedFiles, protectedFilesAt, type ProtectedArea, type ProtectedAreas } from '../shared/protectedAreas.js'
import type { Bbox } from './inView.js'
import { PROTECTED_FROM } from './mapStyle.js'
import type { LatLon } from './planPoints.js'
import { report } from './report.js'
import { ask } from './servers.js'

const loading = new Map<string, Promise<unknown>>()

/** Loads each file once, and again only if it failed. */
function load<T>(file: string): Promise<T> {
  const known = loading.get(file)
  if (known) return known as Promise<T>
  const asked = ask(`${import.meta.env.BASE_URL}protected/${file}`).then((res) => res.json() as Promise<T>)
  loading.set(file, asked)
  asked.catch(() => loading.delete(file))
  return asked
}

async function areasOf(files: string[]): Promise<ProtectedArea[]> {
  const there = new Set(await load<string[]>('index.json'))
  const held = await Promise.all(files.filter((file) => there.has(file)).map((file) => load<ProtectedAreas>(file)))
  return [...new Map(held.flatMap((h) => h.features).map((area) => [area.id, area])).values()]
}

/** Null until they are known, and while `key` is empty. */
function useAreas(key: string): ProtectedArea[] | null {
  const [held, setHeld] = useState<{ key: string; areas: ProtectedArea[] } | null>(null)
  useEffect(() => {
    if (!key) return
    let stale = false
    areasOf(key.split(' '))
      .then((areas) => !stale && setHeld({ key, areas }))
      .catch((e: unknown) => report('loading protected areas', e))
    return () => {
      stale = true
    }
  }, [key])
  return held && held.key === key ? held.areas : null
}

const NONE: ProtectedArea[] = []

/** The protected areas to draw, which are the last ones known while the next are on their way. */
export function useAreasInView(shown: boolean, view: Bbox | null, zoom: number): ProtectedArea[] {
  const key = useMemo(() => {
    if (!shown || !view || zoom < PROTECTED_FROM) return ''
    const [south, west, north, east] = view
    return protectedFiles(utmBounds({ south, west, north, east })).join(' ')
  }, [shown, view, zoom])
  const areas = useAreas(key)
  const [last, setLast] = useState(NONE)
  useEffect(() => {
    if (!key) setLast(NONE)
    else if (areas) setLast(areas)
  }, [key, areas])
  return last
}

/** The protected areas a line touches, null until known. */
export function useAreasUnder(line: { a: LatLon; b: LatLon } | null): ProtectedArea[] | null {
  const areas = useAreas(line ? protectedFilesAt(line.a, line.b).join(' ') : '')
  return useMemo(() => (line && areas ? areasUnder(areas, line.a, line.b) : null), [line, areas])
}
