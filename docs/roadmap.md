# Roadmap

Only what is still open. What exists is described in [measurement.md](measurement.md) and
[pipeline.md](pipeline.md). The measurements behind finished work, and options that were rejected, are in
this file's history up to commit `7a71849`.

## Before sharing with the whole DSV

From the code check and the synthetic user test of 01.01.2027 ([report](synthetic-users/runs/2027-01-01/report.md)), in this order.

- **Never lose a kept line silently.** When the browser refuses to store, the line is listed as kept and is gone after a reload.
  Say so, and say in the save form that lines stay in this browser only.
- **A private contact and a way to remove a place**, with a list of places the search leaves out. Today there is only a public
  issue tracker.
- **Protected areas as a fact on the line** (see Context), with a link to the DAV's rock closures
  (<https://www.dav-felsinfo.de>). Potential lines stand on the Battert rocks today, without a word about it.
- **A domain of its own**, because kept lines do not move along (see Link previews).
- **The opened line in view on phones.** The panel covers it, also when it comes from a link. A line link without a map section
  closes onto the whole of Germany.
- **Errors a person can read**, with a retry: proxy down, no WebGL, a survey that does not answer.
- **Paid proxy plan.** One line in Bavaria takes 74 to 138 requests, so about 700 to 1,400 opened lines use up the free day.
- **Flag a line that runs in the ground.** "No-fall zones 108 m" of 112 m carries no mark, and "optimise" can end there.
- **Explain the colours and the minimum score** where they are shown.

## Simplify

- Take out what nothing uses: `rescoreAtSag`, `rescoreForDisplay`, `IMAGERY_ATTR`, `statesCovered`, `tileId`, `findLines`, and
  `src/tools/slackmap.ts` unless the ISA gives permission.
- Split `App.tsx` (1,569 lines): the rig editor and the optimiser. Move the layer definitions out of `MapView.tsx`.
- The guide as a native `<dialog>`, larger touch targets (some are about 15 px), better contrast.
- **Speed.** Opening a line on a phone over 4G took 7.4 s and 12 MB, with the page blocked for up to 2.4 s. The 3D view also draws
  every frame while nothing moves, which costs battery.

## Planner

- **A page for a building's owner:** map, profile, figures and the note about old data, printable.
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

The places that are in: [`publicSpots.json`](../src/web/publicSpots.json).

- **More sets:** other public highline festivals and events in Germany, such as length records. The source
  material stays out of the repo.

## Context

- **Nature protection.** <https://geodienste.bfn.de/ogc/wfs/schutzgebiet> has all protected areas for the
  whole country, browser-readable, GML only. Fetch once in a tool, simplify, ship as a static file, the
  way `boundaries.ts` does it. Land ownership and former military land have no national source.
- **Approach.** Distance and walking time from the nearest road or path, on the line and as a filter. The feature the visiting
  highliner missed most.
- **Aviation rules** as figures on the line: LuftVG §16a starts at 75 m length and 20 m height. Wording to be checked by the DSV.
- **Seasonality.** The surface model is one point in time, so leaf-on or leaf-off changes the answer.
- **Wind and sun exposure** from the terrain.

## Slackmap

slackmap.com is the ISA's world map, with 897 lines in Germany. Since 30.11.2026 its terms
(<https://raw.githubusercontent.com/International-Slackline-Association/isa/main/slackmap/web/src/app/pages/Terms/index.tsx>)
forbid scripts and reuse in another map without written permission, and its data answers 403. So `npm run slackmap`
must not run again without it. Linking is free. The ISA offers access to projects that serve the community:
ask slackmap@slacklineinternational.org before building any of this:

- **Show the known lines on our map.** The cheapest of the three.
- **Offer our profile view for their lines.** A link is enough. Worth less since Slackmap has a 3D mode of its own.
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

Messengers and Facebook show a card for a link, and a shared link is how most people arrive. Today every link gets
the same English card. Those programs run no JavaScript, and GitHub Pages serves one HTML for all links.

- **Now, without a server:** remove `og:url`. It names the bare page for every link, and Facebook may take that as the
  address to open, so the line would be lost. Title and description in German.
- **A card per link:** a Worker in front of the site fills in the title ("Highline, 494 m") and an image drawn on
  request: a line with its hillshade from above, its profile, length and height; a spot with all its lines from
  above. Needs the site on Cloudflare under its own domain, so that a copied address works as well as the share
  button, and the paid plan, because the free one stops a request after 10 ms of computing.
- **Move before many people use it.** Kept lines belong to the address they were kept under and do not move along.
- **Privacy:** the card shows the place to everybody in the chat without a click. The coordinates are in the link
  anyway, but a secret spot should get the plain card. Images must not be stored or logged.

## Other countries

So that it can be shown to the ISA. Checked in January 2027. The planner comes first, the search stays German until
somebody asks: Find-a-Line already searches abroad, and alpine squares cost five times as much as the average.

- **Say what is coarse, also at the German border.** Mapterhorn answers at zoom 16 with Czech 5 m terrain that is only
  enlarged, so a line at Ostrov looks as if it were measured at 1 m. Its coverage tiles name the source
  (`https://single-archive-tiles.mapterhorn.com/coverage/{z}/{x}/{y}.mvt`); the tile's status does not.
- **Roads, water and buildings before anything else.** They come from a German extract, and a missing block counts as
  "nothing there". Without them a line abroad would show no road below it, and no warning.
- **Switzerland and Austria first:** 1 m terrain or better in Mapterhorn, open surface models a browser can read. Then
  France. Poland, Slovakia, Slovenia and Norway have 1 m terrain too. Czechia has 5 m in Mapterhorn and Italy mostly
  10 m, which is too coarse for rock.
- **What is German in the code:** the gate `inGermany`, the place search, the start view, a handful of texts. Everything
  is computed in UTM 33, which is fine from France to Poland, and wrong by metres in the USA.
- **If the search follows:** about 40 job-hours for Austria, 20 for Switzerland, 140 for France, all free on a public
  repo. The one overview file must be split by country before France.
- **The proxy's daily limit** is shared by all visitors, so the paid plan comes before the announcement.

## Hosting

- **The proxy's daily limit.** Cloudflare's free plan allows 100,000 requests a day, for all visitors together; past
  that, potential lines, roads and water stop loading until the next day. The pipeline no longer uses the proxy.
  If visitors alone come close: longer browser caching first, then the paid plan.
- **Cache headers.** GitHub Pages allows ten minutes for everything. Cloudflare could keep hashed assets
  forever, but that alone is not worth a move.
