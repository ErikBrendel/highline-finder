# Synthetic user test — 30.12.2026

Personas: newcomer (Pixel 7), rigging partner (iPhone 15), urban rigger (desktop), first-highline longliner (Pixel 7), DSV
highliner in Baden-Württemberg (desktop). Stories run: 13, done 10, partly 2, gave up 1. Tested on the deployed site.
Synthetic users find observable friction; they do not show whether real people want or would pay for something.

Findings 1, 2, 5 and 6 and the numbers in 3 and 4 were checked with scripts against the live site and the published
lines. The rest is what testers saw, marked where the cause was confirmed in code.

## Findings

### 1. One line in Bavaria costs 660 to 1,620 proxy requests — blocker for Germany-wide, data, found by the state check
Three spots: 1,619, 833 and 661 requests to `by/a` for a single line, 31 to 80 MB, 24 to 47 s. Other states need 2 to 40.
The free plan allows 100,000 a day for all visitors together, so 60 to 150 Bavarian lines use it up, and then found lines,
roads and water stop loading for everyone.

### 2. On phones, leaving the full view makes the page wider than the screen — blocker, UI, hit by newcomer and rigging partner
On the map view the line's panel (`.details`) lays itself out up to 716 px wide on a 412 px phone, and the page grows with
it. The map guide that opens at that moment is then 600 px wide with its close button off-screen. Reproduced on both
phones, 7 of 9 runs each, also with both guides already seen. Emulated phones; worth one look on a real one.
> "Now there's another one and I can't even get rid of it."

### 3. Found lines break the tool's own 10 m rule as soon as they are opened — confusion, both, hit by first-highline and DSV highliner
The search measured at 5 % fall depth. A line opens at the depth for its length, 6 to 8 % below 150 m, and then hangs lower.
Around Berlin (3,445 lines) an estimated 661 fall under 10 m, among them 302 of the 518 up to 100 m long. In a measured
sample of 40 north-east of Berlin the estimate said 19 and 18 did. The same mismatch is why the filter says 5.0 % and the
panel 7.5 %.
> "You found it for me, and then you tell me it doesn't count?"

### 4. "Max canopy blocked 0 %" shows lines full of trees — friction, data, hit by DSV highliner
All four lines opened under that filter were 24 to 36 % blocked. The filter reads the search's estimated trees, the panel the
measured ones. Of lines listed at 0 %, more than 10 % blocked when measured: 7 of 40 north-east of Berlin, 15 of 40 around
Cottbus. There it is the Jänschwalde mine, where the surface model lies above the terrain. Other states: too few measured.
> "Which of your numbers do I believe?"

### 5. Rhineland-Palatinate never finishes measuring — friction, data, found by the state check
Two spots, "Still measuring this line…" after 60 s. Their server does answer, but took 3 to 4 s for each single request.

### 6. Saxony-Anhalt's surface model answers 500 — confusion, data, found by the state check
Two spots, all 5 requests. Their own server answers 503 when asked directly, so probably an outage: check again. The panel falls back to estimated trees and says so, but the guide promises measured ones.

### 7. A shared line opens on a wall of text, with a second one after it — friction, UI, hit by newcomer, rigging partner, first-highline, urban rigger
The guide covers the line somebody sent. Closing the full view opens the other guide.

### 8. Nothing says where the line is — friction, UI, hit by newcomer and rigging partner
The title is "494 m", the coordinates are at the bottom, and "Google Maps ↗" opens the area without a pin. The rigging
partner's line lay in a working open-cast mine and nothing said so, while the panel read "Clears every hard limit".

### 9. A hand-planned line arrives as "A program found this line" — confusion, UI, hit by urban rigger
Cause confirmed: every line from a link that is not in the reader's own library counts as found (`useSpots.ts:86`). Its name
is not shown either.

### 10. "Clears every hard limit this tool checks" is read as "fine" — confusion, UI, hit by DSV highliner, urban rigger, rigging partner
It stands under red canopy figures, and on a line whose webbing lies on the roof for its last 9 m. By design (canopy is
scored, clearance is waived in no-fall zones), but the sentence does not say so.

### 11. On a phone the panel covers the tapped line — friction, UI, hit by first-highline, newcomer and rigging partner

### 12. The clearance marker in the profile stands in the wrong place — confusion, UI, hit by urban rigger
Cause confirmed: the figure skips the measured no-fall zones, the marker a fixed 10 m at each end (`ProfileChart.tsx:367`). So
"16.0 m" stood where the line had about 23 m of air. The figure may drop when an anchor is raised, and that is correct: the
no-fall zone shrinks and more of the span counts.

### 13. Nothing says what to tie to — friction, UI, hit by first-highline and newcomer
"Anchors: ground to ground" and heights. Trees near the ends only show in 3D and the aerial photo.

### 14. Smaller ones
- "50 m is under the 50 m minimum": rounding, confirmed (`scoring.ts:475`). Urban rigger.
- Red "intersects the ground" while a line is still loading, gone seconds later. DSV highliner.
- Line colours and "Min score" are explained nowhere. DSV highliner.
- "Min exposure" is too coarse at the low end: 10 m sits 9 px from the left stop. First-highline.
- The heat is one flat area over the south and middle of Germany. DSV highliner, and the overview screenshots.
- Aerial photo at the Rutschenfelsen blurred for over 16 s. DSV highliner, one spot, not rechecked.
- Nothing to hand to a building owner: no image or print view. Urban rigger, who gave up here.

## Went well
- Searching a place lands on the right spot; the count and the heat follow the filters ("the best moment").
- Planning a line by two clicks worked at once for both testers who tried it.
- "Computed, not checked", the data table per state and the rig calculator earned trust from the sceptic.
- The urban rigger rates the profile above Google Earth.
- The found places are plausible: rock head to rock head at Hohenwittlingen, across the bend of the Rutschenfelsen.

## Status quo wins
- Permission from an owner: the talk stays human, only the sheet of paper is missing.
- Whether a tree at the anchor holds: somebody has to go there.

## Not tested
- Real phones: pinch, thumbs on the sliders, and whether tapping the coordinates opens a map app on an iPhone.
- The sceptic knew no line with a surveyed length, so "plausible" is not "accurate".
- Saving, editing and secret spots; Bavaria, Hesse, Saxony and North Rhine-Westphalia in the tree sample.
