import { setWorkerUrl } from 'maplibre-gl'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'
import { createRoot } from 'react-dom/client'
import 'maplibre-gl/dist/maplibre-gl.css'
import './styles.css'
import { App } from './App.js'
import { LANG } from './i18n.js'
import { ErrorBoundary } from './ErrorBoundary.js'
import { installTileCache } from './tileCache.js'
import { installShadedTiles } from './shaded.js'
import { installStackedTiles } from './stacked.js'

document.documentElement.lang = LANG
setWorkerUrl(workerUrl)
// All three must run before any map is created, so the first tile request already goes through
// them: the cache, the relief multiply, and the per-survey stack each answer their own scheme.
installTileCache()
installShadedTiles()
installStackedTiles()

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>,
)
