# The search pipeline

Finds candidate lines in Berlin and Brandenburg and writes the dataset the site ships
(`candidates.json` and `meta.json` in `src/web/public/`). The planner does not need it.
How a single line is judged is in [measurement.md](measurement.md).

## Running it

```bash
npm run osm                                                    # once first: roads and water, see below
npm run pipeline                                               # searches only what has no cached result
npm run pipeline -- --chunk 53_729 --chunk 52_729              # recompute these superchunks
npm run pipeline -- 52.134358 13.367475 52.141191 13.392128    # recompute this rectangle: S W N E
npm run pipeline -- --all                                      # recompute everything
```

- **A computed region stays computed.** Neither changed code nor changed parameters trigger a rebuild, so
  after changing the search, name the ground or use `--all`. Each region records when it was computed; the
  run log shows it. Reasons: [`regionCache.ts`](../src/pipeline/regionCache.ts).
- **Naming ground selects, it does not replace.** Every region still reaches the output.
- **Never run two pipelines at once.** Tiles are written non-atomically, so one run can read a file the
  other has half written.

The ground is divided into **superchunks**: 560 squares of 8 km that cover both states (`DEFAULT_CHUNKS`).
Each loads a kilometre beyond its edges and reports only lines whose first anchor it owns, so none is found
twice. A hand-drawn rectangle works too; where one overlaps a chunk, the lines are deduplicated.

Roofs are used as anchors only inside `URBAN_AREAS`, currently Eberswalde. Elsewhere they are obstacles.

## How it works

The naive search is every pair of cells, about 3.7 × 10¹¹ for 1 km². Each stage logs what it eliminated.

1. **Coarse pre-pass.** A 16 m terrain grid decides which 1 km tiles are worth fetching at 1 m. Statewide
   it keeps 18 %.
2. **Ingest.** Download those terrain tiles and assemble a 1 m grid in EPSG:25833.
3. **Openness scan.** For every point on a 5 m grid, cast rays in 64 directions and keep those where
   nothing is in the way and the ground falls away.
4. **Pairing.** Join anchors within `maxLength` that are open towards each other.
5. **Heights.** Pick the attachment heights, 0 to 1.5 m on the ground, that are most level and then
   highest. Offlevel is capped at 3 % of span.
6. **Profile.** Sample the sagging line and measure its clearance. The 0.2 m surface model, more than
   20 times the size of the terrain, is fetched only for corridors a line really crosses.
7. **Score and dedup.** Two lines are the same when both ends are within `dedupRadius`.
8. **Refine.** Move both anchors up to 3 m to the best nearby position.

Each module documents its own algorithm and limits: [`coarse.ts`](../src/pipeline/coarse.ts),
[`openness.ts`](../src/pipeline/openness.ts), [`lines.ts`](../src/pipeline/lines.ts),
[`cache.ts`](../src/pipeline/cache.ts) for the data sources,
[`types.ts`](../src/shared/types.ts) for the output format.

## What comes out

Lines are filed by their anchors: **natural** with both ends on the ground, **urban** with a roof at one
end or both. Surroundings do not count, because what makes a line urban is having to get onto a building.

Elevation profiles are not in the file; the browser measures a line again when it is opened.

Zoomed out, the app draws the same lines as **heat**, summed up on a 250 m grid by score
([`heat.ts`](../src/web/heat.ts)). It answers which valley is worth a trip, not which line to walk.

## Every state: the nationwide search

The same stages on data that exists for all of Germany: Mapterhorn's terrain, the canopy height map, and
OpenStreetMap's buildings as obstacles. Natural lines only, and trees are an estimate.

### What the search is for

Finding lines in **surprising** places, such as the rare one in otherwise flat Brandenburg. Everybody knows that a
highline fits between two mountains, and whoever has a concrete project there plans it by hand to the metre.

A search that is equally thorough everywhere does the opposite: it spends nearly all its time and data on the hills,
on masses of lines that look alike and tell nobody anything new. So:

- **Flat country gets the full detail.** A line missed there is a real loss, and no speed-up may cost one.
- **Steep country gets examples.** A handful per area, so that the map has no holes. Many lines lost there are fine.
- **The richer the ground, the stronger the reduction**, sliding and not as a cutoff, and as early in the pipeline as
  possible: anchors first, pairs follow. Most of what goes would have looked the same in the end anyway.

Judge a speed-up by that: the same lines in flat squares, no emptied km² in steep ones, and the time saved.

### How it reduces

Where the ground is crowded with possible anchors, it draws some of the points by lot in blocks of up to 30 m, and
keeps the most open ones that together open every direction. It measures only the most promising pairs between the same two 25 m cells, and refines only the lines that can
be published, so it holds fewer alternatives per spot than the survey search does.

Two names keep the searches apart: **survey** is the exact one above, on Brandenburg's own survey data,
**nationwide** is this one. In developer mode the map shows the survey lines in Brandenburg and the nationwide
ones elsewhere; the switch at the end of the filters puts the nationwide ones into Brandenburg too, to compare.

```bash
npm run nationwide -- 52_729                  # one 8 km chunk, into data/nationwide/
npm run nationwide:compare                    # against the survey lines
gh workflow run nationwide.yml -f states=Brandenburg,Sachsen
gh workflow run nationwide.yml -f states=Hessen -f then='Bayern;Berlin,Bremen'   # one run after the other
```

The workflow splits the states over 40 jobs. Each chunk's raw result goes to R2 as soon as it is done, and a
chunk already there is not searched again, so a run that failed or ran out of time is simply started again.
Results are numbered: any change that alters which lines are found raises `SEARCH_VERSION` in
[`chunkResult.ts`](../src/pipeline/chunkResult.ts). Older chunks stay published, are listed as `outdated` in
`/lines/index.json`, and are searched again when a run names their state.
The last job merges everything stored so far and publishes it, served by the proxy as `/lines/`. Which lines
are kept is decided in that merge ([`bestLines.ts`](../src/pipeline/bestLines.ts)), so that rule can change
without a new search.

The app loads one overview of every line, reduced to its rough place and what the filters read
([`overview.ts`](../src/shared/overview.ts)), and from zoom 11 on the lines themselves, in 8 km squares
around the view.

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

## Caching

Everything fetched is kept: by the pipeline in `data/cache/`, by the browser in IndexedDB. So a failed run
resumes where it stopped. A 404 is an answer too and is cached as an empty file.

`npm run downsample -- bdom 1 33407-5784 33408-5784` fills the cache for single tiles ahead of a run.
