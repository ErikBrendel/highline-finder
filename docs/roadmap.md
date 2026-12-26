# Roadmap

Only what is still open. What exists is described in [measurement.md](measurement.md) and
[pipeline.md](pipeline.md). The measurements behind finished work, and options that were rejected, are in
this file's history up to commit `6aa8f96`.

## Planner

- **Measured trees in more states.** The biggest gap: outside Brandenburg, Berlin, North
  Rhine-Westphalia, Mecklenburg-Vorpommern, Saxony-Anhalt and Saxony, tree heights are only estimated from
  a satellite map. Find-a-Line (see [related-work.md](related-work.md)) reads a 1 m surface model in
  every state but Schleswig-Holstein and Thuringia, so its source list is the place to start. Unchecked:
  whether a browser may read those services, or only the proxy.
- **Buildings in more states.** Only Brandenburg and Saxony have a city model wired up. Elsewhere
  OpenStreetMap could say where a roof is, for example from OpenFreeMap's vector tiles, and the surface
  model how high. OpenStreetMap's own heights are often missing or guessed.
- **Aerial photos for Hamburg, Hesse and Mecklenburg-Vorpommern.** The Editor Layer Index
  (<https://osmlab.github.io/editor-layer-index/imagery.geojson>, 7 MB) lists services by area.
  Mecklenburg-Vorpommern's own service prints its credit into every tile, so it needs another source.
- **Leash fall and backup fall together on the profile.** The rig calculator computes both, but the chart
  shows one depth at a time. A second, deeper line would show where along the span a mainline failure
  reaches the ground. For a line lower than it is long, that is the check the ISA asks for.
- **Anchor loads.** The tension a rig puts on each anchor, which decides whether the anchors are adequate.
- **Better reference pretensions.** Between 100 m and 1 km the default in `rig.ts` is pieced together, not
  measured. Also missing: segmented lines, and a backup of a different webbing.
- **A side band that follows the sag.** Its width is a fixed 4 % of span, but looser tension widens it as
  surely as it deepens the sag. Either derive it from the fall depth, or let people set both.
- **GPX and KML export**, for the walk in and for every other map tool.
- **A profile with waypoints**, for the walk in and for several lines from one anchor.

## Context

- **Nature protection.** <https://geodienste.bfn.de/ogc/wfs/schutzgebiet> has all protected areas for the
  whole country, browser-readable, GML only. Fetch once in a tool, simplify, ship as a static file, the
  way `boundaries.ts` does it. Land ownership and former military land have no national source.
- **Approach.** Distance and walking time from the nearest road or path.
- **Seasonality.** The surface model is one point in time, so leaf-on or leaf-off changes the answer.
- **Wind and sun exposure** from the terrain.

## Slackmap

slackmap.com is the ISA's world map, with 897 lines in Germany. Its data is static GeoJSON any browser may
read (`data.slackmap.com/geojson/lines/all.geojson`), but **no licence is stated for it**. Ask the ISA
before building any of this:

- **Show the known lines on our map.** The cheapest of the three.
- **Offer our profile view for their lines.** They have no elevation data, and a link is enough.
- **Give measured lengths and heights back** for the 48 German highlines that have figures, through an ISA
  account.

## Search: finding better lines

- **Tree anchors.** The main limitation. Much of the ground is pine forest, people rig in the trees, and
  the search cannot. It needs trunks, not crown heights: the classified laser scans (`als`) can tell them
  apart. Usable height is roughly 80 % of the trunk.
- **Decide the minimum length and height on purpose.** `npm run slackmap` puts only 22 of 43 real German
  highlines inside every hard filter; `minExposure` (10 m) and `minLength` (50 m) refuse nearly all the
  others. Loosen them, or make them a setting.
- **Known-good lines as a regression suite.** Nothing shows what the search misses. Two first entries: a
  church tower to a roof in Eberswalde (`a=52.8321541,13.8205483`, `b=52.8291945,13.8212374`), which it
  does not find, and Vehlen, where lines have been rigged and it finds four.
- **Measured no-fall zones and walk length.** The planner uses them, the search still waives a fixed 10 m
  at each end and ranks by span. `maxSagRatio` then has to be bisected against measured zones, and the
  score's margin term needs a new definition.
- **Search at the planner's default fall depth**, about 3 % at its shallowest, instead of 5 %.
- **A real sag model** in place of a fixed fraction of span. SEILAPLAN
  (<https://github.com/piMoll/SEILAPLAN>) has published, open maths for cable cranes.
- **Attachment height from the terrain.** Every ground anchor gets 0 to 1.5 m. A clean edge needs nothing, a
  rounded slope a tall A-frame. The openness scan computes the shape and throws it away.
- **Anchor quality.** Rock, sand or loose spoil, partly derivable from land cover and geological maps.
- **Anchors on the side of a building.** Urban lines are often rigged off a parapet or a window, metres
  below the roof. Needs LoD2 models.
- **Roofs outside Eberswalde.** `URBAN_AREAS` is one rectangle, and even inside it a flat tile is loaded
  only for a roof 25 m above its surroundings.
- **Refinement before dedup**, and one that can escape a local optimum: levelling one end often makes the
  score worse until the other end follows.
- **Lines up to 800 m.** Brandenburg's relief makes anything beyond about 1 km pointless. The cheap test is
  to raise `maxLength` on a downloaded chunk such as `52_729` and count what appears.
- **Bridge heights.** They come from the surface model, which also sees railings and traffic, so they read a
  metre or two too high.

## Search: cost and scale

- **Fetch the surface model only for lines that survive.** Today it is fetched for every pair that clears
  the terrain. Scoring once without canopy first would save about a third of the biggest download.
- **Road crossings.** Last measured at 32 % of a run. Reuse the nearby roads across a refinement's steps.
- **Work split by anchors, not by index range.** The slowest piece holds up each region; one measured run
  used 4.4 of 9 threads.
- **Recompute what a change touches.** Naming ground should also select every chunk within `maxLength`.
- **Share anchors between neighbouring chunks.** About 23 % are scanned twice.
- **Load candidates by map view.** One `candidates.json` (17 MB) will not survive a much larger search.
- **The pipeline on GitHub Actions**, one job per region. The obstacles are the raster cache, which is
  larger than the Actions cache allows, and survey servers that may throttle a nightly job.
- **Search in the browser**, for any area. The algorithms are platform-independent. Missing: running them
  off the main thread, and deciding how much to fetch.

## Search: Saxony

The Elbsandsteingebirge is the obvious first target, and all the data is open. Tiles are flat URLs in the
same projection as Brandenburg's, and the surface model is about eight times smaller.

- `cache.ts` has one hard-coded survey and `raster.ts` a fixed 1 km tile grid. Both have to become
  properties of the source; Saxony's tiles are 2 km. `src/web/sources.ts` already has that shape.
- Search named chunks first. A statewide run needs a coarse pre-pass, and Saxony has no service for it; the
  federal DGM200 is the candidate.
- Canopy scores will not be comparable with Brandenburg's: this is a 1 m laser scan, that is 0.2 m
  photogrammetry.

Saxony-Anhalt comes later: it needs both another way to fetch data and another projection zone.

## Hosting

- **Cache headers.** GitHub Pages allows ten minutes for everything. Cloudflare could keep hashed assets
  forever, but that alone is not worth a move.
