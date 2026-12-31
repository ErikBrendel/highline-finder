---
name: place-lines
description: Turn documentation of existing highlines (rigging plans, topo drawings, photos, spreadsheets, GPS notes) into lines this app can show - find the ends, tune them on the terrain, check them and export the JSON. Use when someone hands over files about real lines, wants lines placed or corrected from a drawing or a description, or wants to add to the public spots.
---

# Placing documented lines

`npm run place -- <command> <site.json>` does the measuring; reading the documents and judging the result is your part. Site file format and all options: header of `src/tools/placeLines.ts`.

## 1. Collect

Work in the scratchpad. The sources stay out of the repo: they hold names, phone numbers, gear and access agreements.

- PDF: `pdftotext -layout` for tables, `pdfimages -all` for photos, `pdftocairo -svg` for a drawing whose lines are vectors, which gives exact ends.
- Photos: `photos` lists where each was taken, in the site's metres; HEIC to JPG with `sips -s format jpeg`. Look at the photos of every anchor before the first `tune`: whether it is a frame, a tree or bolts, on an edge, a ledge or in the wall. A phone below a cliff is easily 10 m off, and it stands beside the anchor, not on it.
- Write down per line: name, length, how each end is anchored (tree, bolts, frame and its height), and which source says so. Sources from different years disagree; the newest wins.

## 2. Pin the drawing

Pick an `origin` near the middle, then find at least 4 points that are both on the drawing and on `map` (terrain, surface, photo): corners of buildings, cliff edges, road bends. Spread them round the lines. Put the ends of each line under `drawn` in pixels, and run `fit`.

- `fit` says how far each pin is off. One bad pin among good ones is a misread point; all of them bad means the drawing is a sketch or a slanted photo.
- On a slanted photo, whatever is higher than the pins lands too far from the camera. Expect that at every cliff and leave it to `tune`.

Coordinates known outright go straight into `a` and `b`, without a sheet.

## 3. Tune and check

1. Set `bolted` for ends drilled into a cliff face. Every other end belongs on standable ground, and `tune` moves it there.
2. `tune`, then `check` and `map`. Look at the map picture, whole and zoomed in on every group of ends.
3. Ends that share an anchor in the documents must share a place on the map; set the same coordinates by hand.
4. Set `rig` for every line, 0 for bolts and slings at ground level. Left null, the app assumes frames, also on a wall.
5. Where one end is certain and the other is not, the documented length is a circle round the certain one. Look for the edge along it with `ground`, which prints the heights that `map` only shades.
6. Lines from one anchor area leave it in the order of their directions, so they don't cross there.

A line is wrong, whatever its misfit, if it ends on the wrong side of an edge, crosses a line it does not cross on the drawing, or moved more than about 10 m. Then look for a misread pin or name first, and only then tune with a larger `--reach`.

`check` also names lengths more than 5 % off and lines that cross right beside a shared anchor. Beyond that it lists the limits of the automatic search. A real line may break them; an offlevel of several metres usually still means a misplaced end.

## 4. Hand over

`export` writes the spot and prints a link that opens it in the dev server. Open it and look at the profile of a few lines. To correct a spot that is already public, use `export --into src/web/publicSpots.json`: it matches spot and lines by name and keeps their ids. Then `git diff` must show only the lines you meant to change.

For a public spot, add a few words and its sources to `src/web/publicAbout.tsx`: what it was, how sure the ends are, links to published reports. These texts are written in English and German, side by side in `t()`; the names of public spots and lines are in German.

Tell the user which ends are measured, which are tuned guesses, and which names or ends the sources leave open. Never fill a gap silently.

Lines that are already documented publicly (articles, photos, videos) may become public spots. Lines known only from private documents or by word of mouth need the user's OK first; until then, neither the JSON nor coordinates go into a commit.
