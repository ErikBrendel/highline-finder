import { useEffect, useState } from 'react'
import { DEV_MODE, setDevMode } from './devMode.js'
import { cacheStats, clearTileCache } from './tileCache.js'

const REPO = 'https://github.com/ErikBrendel/highline-finder'

/**
 * What this is, for someone who arrived at the map.
 *
 * What the lines on it are comes first, because they are what is on screen and explain nothing of
 * themselves: least of all that no person has looked at them.
 */
const About = () => (
  <>
    <p className="lead">
      Highlines all over Germany, found by a program in public elevation data, and a tool to plan
      your own and send it to someone as a link.
    </p>

    <h2><span className="ico">🔎</span>Found lines</h2>
    <ul>
      <li>
        <b>Computed, not checked.</b> Nobody has looked at them, and many cannot be rigged.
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

    <h2><span className="ico">✏️</span>Plan and share a line</h2>
    <ul>
      <li>
        Find the spot with the <b>search field</b>, by name or by pasted coordinates. Then press{' '}
        <b>Plan a line</b> and tap the map twice, once for each anchor.
      </li>
      <li>
        Drag either anchor to move it, or let <b>optimise</b> walk both to a better spot nearby.{' '}
        <b>Fall depth</b> and <b>rig height</b> are in the line&rsquo;s full view.
      </li>
      <li>
        <b>share</b> sends exactly what you are looking at. Whoever opens it can move the anchors and
        send their version back.
      </li>
    </ul>

    <h2><span className="ico">🛰️</span>The data</h2>
    <ul>
      <li>
        Terrain is the state surveys&rsquo; 1 m laser scan, everywhere in Germany. It can be years
        old, and ground changes, in pits and quarries above all.
      </li>
      <li>
        Trees and roofs are measured too, except in Thuringia and Schleswig-Holstein. There, and in
        the filters everywhere, trees are estimated from satellite images and can be metres off.
      </li>
      <li>Roads, water and most building outlines come from OpenStreetMap.</li>
    </ul>

    <div className="warn">
      <b>What it cannot tell you:</b> who owns the ground, whether it is protected, whether it has
      changed since the survey, whether the tree is sound, or whether anyone may walk in. Access,
      permission and the judgement to rig stay with you.
    </div>

    <h2><span className="ico">💬</span>Feedback and privacy</h2>
    <ul>
      <li>
        Something wrong, missing or confusing?{' '}
        <a href={`${REPO}/issues`} target="_blank" rel="noreferrer">Open an issue on GitHub</a>, best
        with the link to the line. Issues are public, so leave out spots you want to keep quiet.
      </li>
      <li>
        No account, no cookies, no tracking. The lines you keep stay in this browser. Maps and
        heights load from the state surveys and other public services, which see your IP address and
        the area you look at. Some of it passes through a small server of this project, which keeps
        no log. Place names you search for go to komoot&rsquo;s Photon.
      </li>
      <li>A shared link contains the line&rsquo;s coordinates, and so does the request that opens it.</li>
    </ul>
  </>
)

export function Guide({
  onClose,
  onOpenMine,
}: {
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
          <About />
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

