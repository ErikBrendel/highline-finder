# Roadmap

Only what is still open. What exists is described in [measurement.md](measurement.md) and
[pipeline.md](pipeline.md). The measurements behind finished work, and options that were rejected, are in
this file's history up to commit `7a71849`.

## Simplify

- **Speed.** Opening a line on a phone over 4G takes about 9 s and 12 to 13 MB, with the page blocked for up to 1.4 s.
  Our own code is 0.7 MB of that; the rest is mostly the survey's surface model (4 MB) and aerial photos (3.5 MB).

## Planner

- **A page for a building's owner:** map, profile, figures and the note about old data, printable.
- **Aerial photos for Hamburg, Hesse and Mecklenburg-Vorpommern.** Found and tested, a browser can read all three as WMS:
  - Hamburg: `https://geodienste.hamburg.de/wms_dop_zeitreihe_unbelaubt`, layer `dop_zeitreihe_unbelaubt`, taken without
    leaves. "Freie und Hansestadt Hamburg, Landesbetrieb Geoinformation und Vermessung (LGV)", dl-de/by-2.0.
  - Hesse: `https://www.gds-srv.hessen.de/cgi-bin/lika-services/ogc-free-images.ows`, layer `he_dop_rgb`.
    "Geobasisdaten © Hessische Verwaltung für Bodenmanagement und Geoinformation".
  - Mecklenburg-Vorpommern: `https://www.geodaten-mv.de/dienste/doparchiv_wms/service`, layers
    `rgb2023,rgb2024,rgb2025`, without the credit that the state's main service prints into every tile.
    "© GeoBasis-DE/M-V", CC BY 4.0.
- **Measured trees in Thuringia.** The state has a new server, a few weeks old in January 2027, with 1 m files of 8 MB per
  square kilometre, partly readable, through the proxy:
  `https://opengeodata.thueringen.de/hoehendaten/DOM/dom_2020-2025/dom1_32_{E}_{N}_1_th_2020-2025.zip`.
  EPSG:25832, empty cells -9999, "© GDI-Th", CC BY 4.0. The old server answers 200 with an error page.
- **Measured trees in Schleswig-Holstein**, the hard one: 105 MB and 20 s per square kilometre. It needs a 1 m copy of our own,
  about 25 GB after fetching 1.8 TB, so ask the survey first. easygeodata.de has it prepared, but also wants to be asked.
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

The places that are in: [`publicSpots.json`](../src/web/publicSpots.json).

- **More sets:** other public highline festivals and events in Germany, such as length records. The source
  material stays out of the repo.

## Context

- **More about the ground.** Closure times of single rocks, and FFH and bird protection areas. Land ownership and
  former military land have no national source.
- **Approach.** Distance and walking time from the nearest road or path, on the line and as a filter. The feature the visiting
  highliner missed most.
- **Aviation rules** as figures on the line: LuftVG §16a starts at 75 m length and 20 m height. Wording to be checked by the DSV.
- **Seasonality.** The surface model is one point in time, so leaf-on or leaf-off changes the answer.
- **Wind and sun exposure** from the terrain.

## Slackmap

slackmap.com is the ISA's world map, with 897 lines in Germany. Since 30.11.2026 its terms
(<https://raw.githubusercontent.com/International-Slackline-Association/isa/main/slackmap/web/src/app/pages/Terms/index.tsx>)
forbid scripts and reuse in another map without written permission, and its data answers 403. The check against it
(`src/tools/slackmap.ts`, in the history up to `22c1a2d`) is gone for that reason. Linking is free. The ISA offers access to projects that serve the community:
ask slackmap@slacklineinternational.org before building any of this:

- **Show the known lines on our map.** The cheapest of the three.
- **Offer our profile view for their lines.** A link is enough. Worth less since Slackmap has a 3D mode of its own.
- **Give measured lengths and heights back** for the 48 German highlines that have figures, through an ISA
  account.

## Search: finding better lines

- **Tree anchors.** The main limitation. Much of the ground is pine forest, people rig in the trees, and
  the search cannot. It needs trunks, not crown heights: the classified laser scans (`als`) can tell them
  apart. Usable height is roughly 80 % of the trunk.
- **Decide the minimum length and height on purpose.** A check against Slackmap put only 22 of 43 real German
  highlines inside every hard filter; `minExposure` (10 m) and `minLength` (50 m) refuse nearly all the
  others. Loosen them, or make them a setting.
- **Known-good lines as a regression suite.** Nothing shows what the search misses. A first entry:
  Vehlen, where lines have been rigged.
- **Measured no-fall zones and walk length.** The planner uses them, the search still waives a fixed 10 m
  at each end and ranks by span. `maxSagRatio` then has to be bisected against measured zones, and the
  score's margin term needs a new definition.
- **Search at the depth a line of that length really falls.** Search and planner both use 5 %; the rig calculator gives
  about 8 % at 50 m and 3 % from 600 m, so potential lines under about 200 m can fall short once planned for real.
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
- **Trees in the search against trees in the planner.** With the filter at 4 and 7 %, lines opened with up to 87 %.
- **Check the potential lines**: the best ones against real surface models, and against highlines known to exist. On rock the score hardly tells good from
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

## Link previews

A link to a line shows its name, its length and a street map with the line on it (`site/worker.ts`). Still missing:

- **The side view.** The heights would have to be in the link, because the free plan stops a request after 10 ms of
  computing, too little to read terrain.
- **Spots.** They are shared in the link's fragment, which no server sees, so they show the plain card.

## Other countries

So that it can be shown to the ISA. The planner comes first, the search stays German until somebody asks: Find-a-Line
already searches abroad. Sources, addresses and measurements per country: [other-countries.md](other-countries.md).

- **Say what is coarse, also at the German border.** Mapterhorn answers at zoom 16 with Czech 5 m terrain that is only
  enlarged, so a line at Ostrov looks as if it were measured at 1 m. Its coverage tiles name the source
  (`https://single-archive-tiles.mapterhorn.com/coverage/{z}/{x}/{y}.mvt`); the tile's status does not.
- **Roads, water and buildings before anything else.** They come from a German extract, and a missing block counts as
  "nothing there". Without them a line abroad would show no road below it, and no warning.
- **France, Switzerland and Austria first:** 0.5 to 1 m terrain, and surface models a browser reads without the proxy.
  Each needs its map projection; France also a WMS that returns heights, Switzerland a lookup of the file.
- **Then** England, Wales and Norway, just as easy. Poland, with more known lines than France, needs the proxy and large
  files. Slovakia and Slovenia have good terrain, but trees only as estimates.
- **Czechia, with Ostrov as a public spot.** Mapterhorn's terrain there is too coarse for towers and 4 to 5 m out of place.
  Report both to Mapterhorn and offer the survey's 2 m terrain (`dmr5g`); reading it directly would be a second terrain source.
  The spot waits for it, and for the details from people who rig there.
- **What is German in the code:** the gate `inGermany`, the place search, the start view, a handful of texts. Everything
  is computed in UTM 33, which is fine from France to Poland, and wrong by metres in the USA.
- **If the search follows:** computing is free, storage is the limit. The one overview file must be split by country
  before France.
- **The proxy's daily limit** is shared by all visitors. A line in Bavaria takes about 20 requests, so about 5,000 of them use up a day.

## Hosting

- **Storage.** 6.5 of the 10 free GB are used. 2.9 GB are results of search versions 1 to 4, which can be deleted: every square
  has a result of version 5.
- **The proxy's daily limit.** Cloudflare's free plan allows 100,000 requests a day, for all visitors together; past
  that, potential lines, roads and water stop loading until the next day. The pipeline no longer uses the proxy.
  If visitors alone come close: longer browser caching first, then the paid plan.
