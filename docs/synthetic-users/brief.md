# Brief — Highline Finder

A map of possible [highlines](https://en.wikipedia.org/wiki/Slacklining#Highlining) all over Germany, found by
a program in public elevation data, and a planner that measures any span between two anchors you set yourself.

## Start and URL
- Deployed, and what visitors get: <https://erikbrendel.github.io/highline-finder/>. **Test this one**, unless
  the change under test is not deployed yet.
- `npm run dev` → <http://localhost:5173/highline-finder/>. Developer mode is on there by default; set
  `localStorage['highline-finder.dev'] = '0'` to see what a visitor sees.
- No accounts, nothing to install. Everything is in the URL or in the browser's local storage.
- The potential lines are published separately from the site and can change between runs. The version is in
  <https://highline-finder-proxy.erik-brendel.workers.dev/lines/index.json>.
- A shared link to one line:
  `?at=51.876,14.565,51.884,14.575&a=51.8780907,14.5703238&b=51.8821804,14.5675244&rig=1.50,1.40&full=1`

## Main features (as a user sees them)
- **Potential lines:** about 890,000, computed and checked by nobody. Zoomed out they are heat, zoomed in single
  lines. A switch hides them; filters narrow them by length, height and more.
- **Public lines:** 51 lines at 12 places that were really rigged, at festivals for example, with a list and a 3D view
  of a whole spot.
- **Planning a line:** "Plan a line", then two taps on the map. Anchors can be dragged; "optimise" looks for
  something better nearby.
- **A line's details:** elevation profile, length, air, clearance, fall depth, rig heights, warnings about thin
  data. The full view adds a 3D view of the site.
- **The map:** a slider between aerial photo, hillshade and OSM; place search; a button for one's own location.
- **My lines:** lines kept in this browser, optionally secret, with export and import.
- **Sharing:** the address bar follows the view, and "share" sends it.
- **The guide:** one popup, opens on a first visit to the map, not over a line that came with a link. Switches between
  English and German; the first choice follows the browser.
- **Developer mode**, at the bottom of the guide: urban lines near Berlin, and what a score is made of. Not part
  of what is handed out.

## Who it is for
People who rig highlines, first in Berlin and Brandenburg, then all over Germany. Also the people a line gets
sent to.

## How people arrive
- **A shared link** to one line, out of a group chat, usually on a phone.
- **The bare link** to the tool, posted in a group: a messenger, or a Facebook group, which opens it in the Facebook
  app's own browser. That one does not share stored lines with the phone's browser.
- The GitHub repo.

## Environment limits
Testers should not count these against the product:
- Pinch-zoom cannot be emulated. Zoom goes through the +/- buttons or the scroll wheel.
- There is no location in a headless browser, so the crosshair button cannot find one.
- The 3D view needs the graphics card: `"launchOptions": {"channel": "chrome", "args": ["--use-angle=metal",
  "--ignore-gpu-blocklist"]}` in the browser config. Without it, it is slow and can be blank.
- An iPhone is only a Chrome of that size, not Safari.
- The phone's share sheet does not exist, and the clipboard may be refused.
- The network is a fast one. Slow loading over mobile data does not show.

## Privacy
The repo is public and `docs/` is committed, though not deployed. Personas are fictional and must stay so: no
profiles of real, named people, and nothing a real person could be identified from.
