# Roadmap

Only what is still open. What exists is described in [measurement.md](measurement.md) and
[pipeline.md](pipeline.md). The measurements behind finished work, and options that were rejected, are in
this file's history up to commit `7a71849`.

## Planner

- **Measured trees in Thuringia and Schleswig-Holstein**, the last two states where they are estimated.
  Thuringia's download server was down when the others were added. Schleswig-Holstein publishes only files
  far too large to read for one line; easygeodata.de has both states prepared, but asks for permission first.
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

## Public example lines

Real lines, stored in the repo and shown to everybody, because they show best what the tool can do.

- **First set: the DSV Meisterstein festival**, about 20 lines, built from its rigging material. The
  organisers have to agree to publishing the positions; the material itself stays out of the repo.
- **Showing them next to people's own saved lines**, secret or not. Somebody without a saved line should get
  a reduced list with only the public set, so the first view stays as simple as it is.
- **More sets afterwards:** other public highline festivals and events in Germany, such as length records.
  Only lines whose positions are already published.

## Context

- **Nature protection.** <https://geodienste.bfn.de/ogc/wfs/schutzgebiet> has all protected areas for the
  whole country, browser-readable, GML only. Fetch once in a tool, simplify, ship as a static file, the
  way `boundaries.ts` does it. Land ownership and former military land have no national source.
- **Approach.** Distance and walking time from the nearest road or path.
- **Seasonality.** The surface model is one point in time, so leaf-on or leaf-off changes the answer.
- **Wind and sun exposure** from the terrain.

## Slackmap

slackmap.com is the ISA's world map, with 897 lines in Germany. Its data
(`data.slackmap.com/geojson/lines/all.geojson`) was open to anyone until it began answering 403 in December
2026, which also stops `npm run slackmap`, and **no licence is stated for it**. Ask the ISA before building
any of this:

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
- **Known-good lines as a regression suite.** Nothing shows what the search misses. A first entry:
  Vehlen, where lines have been rigged.
- **Measured no-fall zones and walk length.** The planner uses them, the search still waives a fixed 10 m
  at each end and ranks by span. `maxSagRatio` then has to be bisected against measured zones, and the
  score's margin term needs a new definition.
- **Search at the depth a line of that length really falls.** Search and planner both use 5 %; the rig calculator gives
  about 8 % at 50 m and 3 % from 600 m, so found lines under about 200 m can fall short once planned for real.
- **A real sag model** in place of a fixed fraction of span. SEILAPLAN
  (<https://github.com/piMoll/SEILAPLAN>) has published, open maths for cable cranes.
- **Attachment height from the terrain.** Every ground anchor gets 0 to 1.5 m. A clean edge needs nothing, a
  rounded slope a tall A-frame. The openness scan computes the shape and throws it away.
- **Anchor quality.** Rock, sand or loose spoil, partly derivable from land cover and geological maps.
- **Anchors on the side of a building.** Urban lines are often rigged off a parapet or a window, metres
  below the roof. Needs LoD2 models.
- **Roofs as anchors.** The search finds natural lines only; to it a building is an obstacle.
- **Refinement before dedup**, and one that can escape a local optimum: levelling one end often makes the
  score worse until the other end follows.
- **Lines up to 800 m.** The cheap test is to raise `maxLength` on one square such as `52_729` and count
  what appears.
- **Bridge heights.** They come from the surface model, which also sees railings and traffic, so they read a
  metre or two too high.

## Search: cost and scale

- **Reuse the nearby roads** across a refinement's steps, instead of looking them up at each one.
- **Share anchors between neighbouring squares.** About 23 % are scanned twice.
- **Check the found lines**: the best ones against real surface models, and against highlines known to exist. On rock the score hardly tells good from
  very good.
- **Newer terrain in open pits.** Mapterhorn can hold an older survey than the state's own service: at one sand pit in
  Brandenburg 38 % of the cells were more than 1 m off, so lines are found across ground that has since moved.
  Mapterhorn stays the only source, because one consistent terrain matters more. Marking or skipping active
  pits would be the way out.
- **Gaps in the canopy map.** A strip up to 1.5 km wide along 13.96° E, on and off from 51.4° to 53.9° N, has no
  trees. The search patches it with ESA WorldCover and the surface model. Reported to Meta's Data for Good in
  December 2026; once it is fixed there, the patch can go.
- **Search in the browser**, for any area. The algorithms are platform-independent. Missing: running them
  off the main thread, and deciding how much to fetch.

## Hosting

- **The proxy's daily limit.** Cloudflare's free plan allows 100,000 requests a day, for all visitors together; past
  that, found lines, roads and water stop loading until the next day. The pipeline no longer uses the proxy.
  If visitors alone come close: longer browser caching first, then the paid plan.
- **Cache headers.** GitHub Pages allows ten minutes for everything. Cloudflare could keep hashed assets
  forever, but that alone is not worth a move.
