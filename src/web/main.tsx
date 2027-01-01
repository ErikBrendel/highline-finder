import { setWorkerUrl } from 'maplibre-gl'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'
import { useEffect } from 'react'
import { createRoot } from 'react-dom/client'
import 'maplibre-gl/dist/maplibre-gl.css'
import './styles.css'
import { App } from './App.js'
import { receive } from './handover.js'
import { useLang } from './i18n.js'
import { ErrorBoundary } from './ErrorBoundary.js'
import { installTileCache } from './tileCache.js'
import { installShadedTiles } from './shaded.js'
import { installStackedTiles } from './stacked.js'

setWorkerUrl(workerUrl)
// All three must run before any map is created, so the first tile request already goes through
// them: the cache, the relief multiply, and the per-survey stack each answer their own scheme.
installTileCache()
installShadedTiles()
installStackedTiles()
// Before the first render, which reads the kept lines.
const arrived = receive()

/** Renders everything again when the language is switched, which is all it takes: no text outlives a render. */
function Root() {
  const lang = useLang()
  useEffect(() => {
    document.documentElement.lang = lang
  }, [lang])
  return (
    <ErrorBoundary>
      <App arrived={arrived} />
    </ErrorBoundary>
  )
}

createRoot(document.getElementById('root')!).render(<Root />)
