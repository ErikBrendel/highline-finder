import { useEffect, useState } from 'react'
import type { GuideKind } from './useGuide.js'
import { CoverageMap } from './CoverageMap.js'
import { DEV_MODE, setDevMode } from './devMode.js'
import { cacheStats, clearTileCache } from './tileCache.js'

/**
 * The panel that says what this is, open until it is closed.
 *
 * There are two arrivals and they want different pages. Someone who opens the map is looking at
 * hundreds of thousands of lines that explain none of themselves: not where the measurements come
 * from, not that nobody has checked them, not that the anchors can be dragged. Someone who follows
 * a link into the full-screen view is looking at one line and wants to know what it is -- and the
 * map guide, laid over that, buries the thing they came for under a page about filters they cannot
 * see.
 *
 * So: one guide per view, and whichever view you land in is the one you are told about. The other
 * is shown once, the first time you reach it.
 *
 * Both are in this file on purpose. They share a frame, a closing animation and -- the part that
 * matters -- the same warning, which is the one paragraph neither arrival may miss. Kept apart they
 * would drift; kept here the duplication is visible to whoever edits either.
 */

/** The one paragraph both arrivals get, because it is the one neither may miss. */
const Caveat = () => (
  <div className="warn">
    <b>What it cannot tell you:</b> who owns the ground, whether it is protected, whether it has
    changed since the survey, whether the tree is sound, or whether anyone may walk in. Access,
    permission and the judgement to rig stay with you.
  </div>
)

/**
 * For someone who followed a link into one line.
 *
 * Short, because there is a picture behind this panel that they are trying to get to, and every
 * sentence here is a sentence between them and it. Nothing about coverage or filters: that is the
 * map's guide, and they will get it when they reach the map.
 *
 * Nothing here claims a resolution or a data source, because the line in front of them may be a
 * found one or two anchors somebody dropped on the far side of the country, and those are measured
 * against different surveys. The panel itself says when the ground under this
 * line is thinner than it looks.
 */
const LineGuide = () => (
  <>
    <p className="lead">
      One span, measured against the public survey of the ground it crosses.
    </p>
    <p className="lead quiet">
      A possible line, not a logged spot. Nothing here records whether anyone has ever rigged it.
    </p>

    <h2><span className="ico">📐</span>What was measured</h2>
    <ul>
      <li>
        The ground along the whole span, what is standing on it wherever a surface model covers
        that ground, and the curve a loaded line actually hangs in.
      </li>
      <li>Length, air and clearance are measured rather than estimated.</li>
      <li>Where the survey is thinner than that, the panel says so instead of quietly guessing.</li>
    </ul>

    <h2><span className="ico">🎚️</span>What you can change</h2>
    <ul>
      <li><b>Fall depth</b> and the <b>rig height</b> at each end. Everything re-measures as you move them.</li>
      <li>Drag either anchor to move the span itself.</li>
      <li>The address bar follows all of it, so <b>share</b> sends exactly what you are looking at.</li>
    </ul>

    <h2><span className="ico">🗺️</span>Behind this</h2>
    <ul>
      <li>Close the full view and the map is underneath it.</li>
    </ul>

    <Caveat />
  </>
)

/**
 * For someone who arrived at the map.
 *
 * What the lines on it are comes first, because they are what is on screen and explain nothing of
 * themselves: least of all that no person has looked at them.
 */
const MapGuide = () => (
  <>
    <p className="lead">
      Highlines all over Germany, found by a program in public elevation data, and a tool to plan
      your own and send it to someone as a link.
    </p>

    <h2><span className="ico">🔎</span>Found lines</h2>
    <ul>
      <li>
        <b>Computed, not checked.</b> Nobody has looked at them. Many cannot be rigged, and
        whether you may go there, or whether the place is protected, was not considered.
      </li>
      <li>
        Zoomed out they are drawn as heat: the brighter, the more and better ones are there. Zoom
        in for the lines, and click one for its profile.
      </li>
      <li>
        <b>Filters</b> narrow them by length, exposure, trees in the way or fall depth. The
        eye hides them all.
      </li>
      <li>Both ends are on the ground. Lines from a roof you have to plan yourself.</li>
    </ul>

    <h2><span className="ico">✏️</span>Plan a line</h2>
    <ul>
      <li>
        Find the spot with the <b>search field</b> on the map, by name or by pasted coordinates. Names
        are looked up by komoot&rsquo;s Photon, so what you type there is sent to them.
      </li>
      <li>
        Press <b>Plan a line</b>, then tap the map twice: once for each anchor. Right-clicking the
        map, or tapping it on a phone, sets either point on its own.
      </li>
      <li>Drag either anchor to move it. The profile re-measures as it moves.</li>
      <li>
        <b>Fall depth</b> and the <b>rig height</b> at each end are in the line&rsquo;s panel;{' '}
        <b>optimise</b> walks both anchors to a better spot nearby.
      </li>
    </ul>

    <h2><span className="ico">🔗</span>Share it</h2>
    <ul>
      <li>
        The address bar follows the line and the view, so <b>share</b> sends exactly what you are
        looking at. Whoever opens it can move the anchors and send their version back.
      </li>
    </ul>

    <h2><span className="ico">🛰️</span>The data</h2>
    <ul>
      <li>
        Terrain and canopy, published free and open by the state surveys. Where a state&rsquo;s
        canopy cannot be read, it is estimated from Meta and WRI&rsquo;s satellite canopy map,
        which can be metres off.
      </li>
      <li>
        Terrain is a laser scan that can be years old. Ground changes, in pits and quarries above all,
        so check on site.
      </li>
      <li>
        Buildings, from the 3D city models of Brandenburg and Saxony and from OpenStreetMap
        elsewhere. A roof counts as ground you can anchor on, at the height the survey measured it.
        Where the canopy is only estimated, that height is OpenStreetMap&rsquo;s or a guess, and the
        line says so.
      </li>
      <li>How much there is to measure against differs by state:</li>
    </ul>
    <CoverageMap />

    <Caveat />
  </>
)

export function Guide({
  kind,
  onClose,
  onOpenMine,
}: {
  kind: GuideKind
  onClose: () => void
  /** Opens the list of kept lines, which is where a file of them is imported. */
  onOpenMine: () => void
}) {
  /**
   * Kept on the page until it has finished leaving.
   *
   * CSS cannot animate an element that is being removed, so closing sets a flag instead of
   * unmounting, the stylesheet plays the arrival backwards, and `onClose` is called when that
   * animation ends. Every way out goes through `leave` for that reason -- the backdrop, the button
   * and Escape -- so none of them can skip the flight back to the corner the guide came from.
   */
  const [closing, setClosing] = useState(false)
  const leave = () => setClosing(true)

  /**
   * A backstop, because the failure this guards against is one that has already happened once.
   *
   * Unmounting hangs off `animationend`, and an animation that never runs never ends -- the first
   * version of the leaving animation reused the arrival's name, so the browser did not restart it,
   * nothing fired, and the invisible backdrop stayed over the page eating clicks. Whatever the
   * stylesheet does or fails to do, the dialog goes after this.
   */
  useEffect(() => {
    if (!closing) return
    const late = setTimeout(onClose, 900)
    return () => clearTimeout(late)
  }, [closing, onClose])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') leave()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  return (
    <div className="guidewrap" data-closing={closing || undefined} onClick={leave}>
      <div
        className="guide"
        role="dialog"
        aria-modal="true"
        aria-label="About Highline Finder"
        onClick={(e) => e.stopPropagation()}
        // On the card rather than the backdrop: the card is what moves, and the two animations are
        // not the same length. Guarded, because the arrival ends here too.
        onAnimationEnd={() => closing && onClose()}
      >
        <div className="head">
          <strong>Highline Finder</strong>
          <button className="close" onClick={leave}>
            close
          </button>
        </div>
        <div className="body">
          {kind === 'line' ? (
            <LineGuide />
          ) : (
            <MapGuide />
          )}
          <div className="housekeeping">
            Lines exported from another browser?{' '}
            <button onClick={() => { onOpenMine(); leave() }}>Import them</button>
          </div>
          <TileCache />
          <div className="housekeeping">
            {DEV_MODE ? 'Developer mode is on: the filters can add urban lines, from a roof, near Berlin only. ' : ''}
            <button onClick={() => setDevMode(!DEV_MODE)}>{DEV_MODE ? 'Turn off' : 'Developer mode (work in progress)'}</button>
          </div>
        </div>
      </div>
    </div>
  )
}

/**
 * Basemap tiles are served with `no-cache`, so they are cached in IndexedDB instead. Showing the
 * size makes that visible rather than mysterious, and gives a way out if it ever misbehaves.
 */
function TileCache() {
  const [stats, setStats] = useState(cacheStats())
  useEffect(() => {
    // Reads an in-memory index, so polling costs nothing and keeps the figure live as tiles load.
    const t = setInterval(() => setStats(cacheStats()), 2000)
    return () => clearInterval(t)
  }, [])
  return (
    <div className="housekeeping">
      {stats.count} map tiles kept on this device, {(stats.bytes / 1048576).toFixed(0)} MB.{' '}
      <button onClick={() => void clearTileCache().then(() => setStats(cacheStats()))}>Clear</button>
    </div>
  )
}

