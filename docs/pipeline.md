# The search pipeline

Finds highlines all over Germany and publishes them for the site to load. The planner does not need it.
How a single line is judged is in [measurement.md](measurement.md).

## Running it

```bash
npm run nationwide -- 52_729                  # one 8 km square, into data/nationwide/
gh workflow run nationwide.yml -f states=Brandenburg,Sachsen
gh workflow run nationwide.yml -f states=Hessen -f then='Bayern;Berlin,Bremen'   # one run after the other
gh workflow run nationwide.yml   # only publish again
gh workflow run nationwide.yml -f country=Liechtenstein -f then='Switzerland;Austria'   # other countries, for developer mode only
```

- **The workflow splits the states over 40 jobs.** Each square's raw result goes to R2 as soon as it is done,
  and a square already there is not searched again, so a run that failed or ran out of time is simply
  started again.
- **Results are numbered.** Any change that alters which lines are found raises `SEARCH_VERSION` in
  [`chunkResult.ts`](../src/pipeline/chunkResult.ts). Older squares stay published, are listed as `outdated`
  in `/lines/index.json`, and are searched again when a run names their state.
- **The last job publishes.** It merges everything stored so far, and the proxy serves it as `/lines/`. Which
  lines are kept is decided by [`bestLines.ts`](../src/pipeline/bestLines.ts), per square before it is stored and again
  in that merge. So a stricter rule needs no new search, a looser one does.
- **Other countries are kept apart**, raw results and published lines both, so a German run never mixes with them. Their
  roads, water and buildings are built in the run itself, and the planner does not have them.
- **Never run two searches at once on one machine.** One can read a file the other has half written.

Each square loads a margin beyond its edges and reports only lines whose first anchor it owns, so none is
found twice.

## What the search is for

Finding lines in **surprising** places, such as the rare one in otherwise flat Brandenburg. Everybody knows that a
highline fits between two mountains, and whoever has a concrete project there plans it by hand to the metre.

A search that is equally thorough everywhere does the opposite: it spends nearly all its time and data on the hills,
on masses of lines that look alike and tell nobody anything new. So:

- **Flat country gets the full detail.** A line missed there is a real loss, and no speed-up may cost one.
- **Steep country gets examples.** A handful per area, so that the map has no holes. Many lines lost there are fine.
- **The richer the ground, the stronger the reduction**, sliding and not as a cutoff, and as early in the pipeline as
  possible: anchors first, pairs follow. Most of what goes would have looked the same in the end anyway.

Judge a speed-up by that: the same lines in flat squares, no emptied km² in steep ones, and the time saved.

## How it works

The naive search is every pair of cells, about 3.7 × 10¹¹ for 1 km². Each stage cuts that down.

1. **Load the ground.** Mapterhorn's terrain, the canopy height map as trees, and OpenStreetMap's buildings
   as obstacles.
2. **Openness scan.** Cast rays in 64 directions from each point and keep those where nothing is in the way
   and the ground falls away. Where the ground is crowded with possible anchors, some of the points are drawn
   by lot in blocks of up to 30 m, and the most open ones that together open every direction are kept.
3. **Pairing.** Join anchors within `maxLength` that are open towards each other. Only the most promising
   pairs between the same two 25 m cells are measured.
4. **Heights.** Pick the attachment heights, 0 to 1.5 m on the ground, that are most level and then highest.
   Offlevel is capped at 3 % of span.
5. **Profile.** Sample the sagging line and measure its clearance.
6. **Score and dedup.** The score only orders lines here and in the optimiser, the app never shows it. Two lines are the same when both ends are within `dedupRadius`.
7. **Refine.** Move both anchors up to 3 m to the best nearby position, for the lines that can be published.

Each module documents its own algorithm and limits: [`openness.ts`](../src/pipeline/openness.ts),
[`lines.ts`](../src/pipeline/lines.ts), [`mapterhorn.ts`](../src/pipeline/mapterhorn.ts) for the
terrain, [`types.ts`](../src/shared/types.ts) for the output format.

## What comes out

**Natural** lines only, with both ends on the ground. A line with an end on a roof is **urban** and has to be
planned by hand; the ones developer mode shows (`src/web/public/urban.json`) are a fixed leftover of an
earlier search over parts of Brandenburg that no longer exists. Trees are an estimate, so the canopy figures can be metres off. Elevation profiles are not in
the files; the browser measures a line again when it is opened.

The app first loads a few lines of each square, standing for the others, in one file for the whole country, then an
overview of every line for the ground in view, in files of 64 km, both reduced to the rough place and what the filters
read ([`overview.ts`](../src/shared/overview.ts)). From zoom 11 on it loads the lines themselves, in 8 km squares
around the view. Zoomed out it draws them as **heat**, counted on a grid
([`heat.ts`](../src/web/heat.ts)): that answers which valley is worth a trip, not which line to walk.

## OpenStreetMap data

Roads and water for all of Germany are built here, not queried from Overpass. The pipeline and the browser
read the same blocks, so a found and a planned line cannot disagree about a road.

```bash
npm run osm -- --fresh          # download a new Geofabrik extract (4.7 GB), rebuild data/osm/
npm run osm:buildings           # building outlines, for the planner only
npm run osm:upload              # upload both under a new version, then switch their index to it
npm run osm:upload -- --prune   # next time: drop all but the newest two versions
```

The blocks live in the `highline-finder-osm` R2 bucket, served to the site by the proxy as `/osm/`; the pipeline reads the bucket directly. A block missing
from the index means there is nothing in that square; a listed block that does not load is a broken
deployment. Format: [`osmBlocks.ts`](../src/shared/osmBlocks.ts).

## Hidden places

Places somebody asked us not to show are listed in `hidden.json` at the top of the R2 bucket, as
`[{"lat": 51.0, "lon": 14.0, "radius": 300}]`. Publishing drops every line that comes into one. The list is not in this
repo, which is public, and the proxy does not serve it. After adding a place, run the publish workflow and delete the older
versions under `lines/`, which stay readable until then.

## Protected areas

`npm run protected` reads nature reserves, national parks, core zones and natural monuments from Overpass and
writes them to `src/web/public/protected/`. Publishing marks each line that touches one, and the site hides those
unless asked, so run the publish workflow after changing them. The source is OpenStreetMap because the federal agency's
service (BfN) refuses scripts.

## Caching

Everything fetched is kept: by the pipeline in `data/cache/`, by the browser in IndexedDB, except the potential lines
themselves, which are left to its ordinary cache. So a failed run
resumes where it stopped. A 404 is an answer too and is cached as an empty file.
