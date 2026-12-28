import { useEffect, useState } from 'react'
import type { GuideKind } from './useGuide.js'
import { CoverageMap } from './CoverageMap.js'
import { DEV_MODE, setDevMode } from './devMode.js'
import type { SearchedGround } from './integration.js'
import { cacheStats, clearTileCache } from './tileCache.js'

/**
 * The panel that says what this is, open until it is closed.
 *
 * There are two arrivals and they want different pages. Someone who opens the map is looking at
 * twenty-five thousand red lines over Brandenburg that explain none of themselves: not where the
 * measurements come from, not why there is nothing past the border, not that the anchors can be
 * dragged. Someone who follows a link into the full-screen view is looking at one line and wants to
 * know what it is -- and the map guide, laid over that, buries the thing they came for under a page
 * about filters they cannot see.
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
    <b>What it cannot tell you:</b> who owns the ground, whether it has changed since the survey,
    whether the tree is sound, or whether anyone may walk in. Access, permission and the judgement to rig stay with you.
  </div>
)

/**
 * For someone who followed a link into one line.
 *
 * Short, because there is a picture behind this panel that they are trying to get to, and every
 * sentence here is a sentence between them and it. Nothing about coverage, filters or the urban
 * half: that is the map's guide, and they will get it when they reach the map.
 *
 * Nothing here claims a resolution or a data source, because the line in front of them may be a
 * found one in Brandenburg or two anchors somebody dropped on the far side of the country, and
 * those are measured against different surveys. The panel itself says when the ground under this
 * line is thinner than it looks.
 */
const LineGuide = () => (
  <>
    <p className="lead">
      One span, measured against the public survey of the ground it crosses.
    </p>
    <p className="lead quiet">
      A planned line, not a logged spot. Nothing here records whether anyone has ever rigged it.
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
 * For someone who arrived at the map without the search: a planner, and nothing to browse.
 *
 * Placing the two anchors comes first, because on this map it is the only thing there is to do and
 * nothing else on screen says how.
 */
const PlannerGuide = () => (
  <>
    <p className="lead">
      Plan a highline anywhere in Germany, measured against the public survey of the ground it
      crosses, and send it to someone as a link.
    </p>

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
    <CoverageMap searched={null} />

    <Caveat />
  </>
)

/** For someone who arrived at the map with the search on. The original guide. */
const MapGuide = ({ searched }: { searched: SearchedGround[] | null }) => (
  <>
    <p className="lead">
      Candidate highlines, found by a program that measures public elevation data.
    </p>

    <h2><span className="ico">🛰️</span>The data</h2>
    <ul>
      <li>
        Terrain and canopy, published free and open by the state surveys, or estimated from Meta and
        WRI&rsquo;s satellite canopy map where a state&rsquo;s cannot be read. Buildings from
        the 3D city models of Brandenburg and Saxony, and from OpenStreetMap elsewhere.
      </li>
      <li>
        Terrain is a laser scan that can be years old. Ground changes, in pits and quarries above all,
        so check on site.
      </li>
      <li>
        Anywhere in Germany you can place two anchors by hand and have the span measured against
        the real ground. What differs is how much there is to measure it against:
      </li>
    </ul>
    <CoverageMap searched={searched} />

    <h2><span className="ico">🗺️</span>On the map</h2>
    <ul>
      <li>
        <b>Lines</b> hang where they are drawn, from a town-wide zoom inward. Click one for its
        ground profile.
      </li>
      <li>Zoomed out, the same lines are drawn as heat: the brighter, the more and better ones are there.</li>
      <li>
        <b>Background</b>: orthophoto (satellite), hillshade or OSM, with the option to mix them.
      </li>
    </ul>

    <h2><span className="ico">🌲</span>Natural and urban</h2>
    <ul>
      <li><b>Natural</b> &mdash; both ends on the ground, in every state searched.</li>
      <li>
        <b>Urban</b> &mdash; one end on a roof. Unfinished: only inside a few rectangles in
        Brandenburg, and off until you switch it on in the filters.
      </li>
    </ul>

    <h2><span className="ico">🎚️</span>Filters</h2>
    <ul>
      <li><b>Fall depth</b> hides the lines that would no longer clear the terrain.</li>
      <li>Use score, length, exposure, canopy and offlevel to narrow the results.</li>
    </ul>

    <h2><span className="ico">✏️</span>Lines of your own</h2>
    <ul>
      <li>Drag either anchor of a selected line; it re-measures as it moves.</li>
      <li>Right-click the map for <b>Set point A</b> / <b>B</b> to plan a span anywhere.</li>
      <li>The address bar follows the view, so a link is the map as you left it.</li>
      <li>The crosshair beside the zoom buttons puts the map where you are.</li>
    </ul>

    <Caveat />
  </>
)

export function Guide({
  kind,
  onClose,
  searched,
  onOpenMine,
}: {
  kind: GuideKind
  onClose: () => void
  searched: SearchedGround[] | null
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
          ) : DEV_MODE ? (
            <MapGuide searched={searched} />
          ) : (
            <PlannerGuide />
          )}
          <div className="devswitch">
            Lines exported from another browser?{' '}
            <button onClick={() => { onOpenMine(); leave() }}>Import them</button>
          </div>
          <TileCache />
          <DevSwitch />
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
    <div className="devswitch">
      {stats.count} map tiles kept on this device, {(stats.bytes / 1048576).toFixed(0)} MB.{' '}
      <button onClick={() => void clearTileCache().then(() => setStats(cacheStats()))}>Clear</button>
    </div>
  )
}

/**
 * The way into the automated search, which is off by default.
 *
 * Findable rather than hidden: anyone curious enough to read to the bottom of the guide can switch
 * it on. The confirmation is there because what it switches on is unfinished and much heavier to
 * load, and that should be a decision rather than a stray click.
 */
function DevSwitch() {
  const [asking, setAsking] = useState(false)
  if (DEV_MODE) {
    return (
      <div className="devswitch">
        Developer mode is on: found lines and their filters are shown.{' '}
        <button onClick={() => setDevMode(false)}>Turn off</button>
      </div>
    )
  }
  if (!asking) {
    return (
      <div className="devswitch">
        <button onClick={() => setAsking(true)}>Developer mode (work in progress)</button>
      </div>
    )
  }
  return (
    <div className="devswitch" data-asking>
      <p>
        <b>Switch on the automated search?</b> It shows tens of thousands of lines found by a
        program, in some states so far. It is unfinished: many of them are not riggable,
        and the data takes a while to load. The page reloads.
      </p>
      <button onClick={() => setDevMode(true)}>Switch on</button>
      <button onClick={() => setAsking(false)}>Cancel</button>
    </div>
  )
}
