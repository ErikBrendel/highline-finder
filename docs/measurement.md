# How a line is measured

The planner and the search run the same code ([`src/shared/`](../src/shared)), so a line you place and
a line that was found have comparable numbers. Every threshold is in
[`params.ts`](../src/pipeline/params.ts), with the reason for its value.

## The height layers

| Layer | Source | Role |
|---|---|---|
| Ground | The states' 1 m laser-scan terrain models, read from Mapterhorn for all of Germany | **Hard constraint.** The line must clear it. |
| Trees and structures | Surface model where a browser can read one, else Meta and WRI's satellite canopy map | **Scored, not enforced.** How much canopy the line runs through. |
| Buildings | 3D city models in Brandenburg and Saxony, OpenStreetMap outlines elsewhere | **Hard constraint, and an anchor.** Merged into the ground. |
| Roads, rail, water | OpenStreetMap | **Hard constraint.** Changes the clearance owed at that point. |

Heights are metres above sea level in DHHN2016. In Brandenburg the two models agree on open ground to
±0.2 m, which is the practical accuracy ceiling. The satellite canopy map can be metres off. In the nationwide search, forest that map leaves out (ESA WorldCover says where) takes the surface model's height, or 20 m where there is none.

In Brandenburg the planner's trees are slightly too low: the survey's service resamples its 0.2 m surface
model instead of taking the tallest point of each cell. It under-reports canopy by more than a metre
on 16 % of cells.

The planner and the search read the same terrain tiles, so a line stands on the ground it was found on. The
search always estimates trees, so where the planner has them measured its canopy figures can differ.

Terrain can be years old. Where the surface model lies more than 3 m below it, earth was moved between the
two surveys, and the panel says so. A pit that was filled up looks like trees and is not noticed.

A roof is as high as the surface model says. Only Schleswig-Holstein and Thuringia have none a browser can
read: there a roof is as high as OpenStreetMap says, which knows it for about one building in ten. The rest
are taken as 10 m, and the panel says so when a line crosses one.

## Sag

One number, the fall depth, says how far the line drops at midspan as a percent of span. The calculator
behind its "?" derives it from webbing, pretension, walker and backup slack; see
[`rig.ts`](../src/web/rig.ts).

The dataset was searched at 5 %, and every line opens at that. It is the tight end of what people rig: the
calculator gives lines under about 200 m more. A potential line stores the largest sag it
still clears, so the slider filters all of them exactly. Going below 5 % would not add lines: those were
never searched.

## A band, not a ray

Measured as a ray, a line threads between two pines three metres apart and reports clear air. Wind and
the walker push it sideways, so clearance is measured across a lens: zero width at the anchors, widest at
midspan.

The half-width there is 4 % of span. A tensioned line deflects by `F·L/(4·T)` whichever way the load
points, so a side excursion is a sag turned by ninety degrees. A 60 m line gets ±2.4 m, a 400 m line
±16 m.

Exposure and canopy stay centreline figures: exposure means the height above what is directly
underneath, and canopy is too uncertain to widen. The chart draws the band's trees one shade lighter.

## What the line passes over

Over ground a line owes 3 m, over water 1 m. Where OSM says water but the terrain drops more than 2 m
within 5 m, it is a dry bank and owes 3 m: flooded pits are mapped to a shore the water has not reached yet.
A level terrace on such a bank still counts as water. Roads and rail add to the 3 m:

| | extra | total | OpenStreetMap |
|---|---|---|---|
| path | +0 m | 3 m | `path` `footway` `bridleway` `steps` `track` `pedestrian` |
| cycle | +3 m | 6 m | `cycleway`, made-up `track`, driveways |
| street | +8 m | 11 m | `residential` `living_street` `unclassified` `service` |
| road | +12 m | 15 m | `tertiary` `secondary` `primary` |
| highway | +20 m | 23 m | `motorway` `trunk` `busway`, and every railway |

The steps follow what can be closed for a rigging day: a forest path can be, a motorway cannot. A road
counts as soon as it is inside the band, not only where the line crosses it. Tunnels are ignored. Exact
rules: [`roads.ts`](../src/shared/roads.ts).

## Reading the results

**Terrain clearance is enforced, canopy is only scored.** In closed forest most potential lines have a high
"canopy blocked" figure and cannot be walked as they are. Look at that before the score.

**A planned line is never hidden.** If it does not work, the panel says why.

**Height against length.** The ISA's 2015 guidance asked for at least `length/3 + 3 m` of height, so that
a fall into the backup would not reach the ground. The 2017 revision dropped that rule. It calls any line
lower than it is long a "low highline", which needs a backup tight enough to keep a mainline failure from
becoming a ground fall. Nearly every line in Brandenburg is one.

- ISA, *Highlining — 10 points*, v3 2015: <https://slackline.us/wp-content/uploads/2015/03/Highlining-10pointsENv3layout.pdf>
- ISA, *Highline — The most important points*, v4 2017: <https://slacklineinternational.org/wp-content/uploads/2017/03/Highline-Important-Points-EN-v4.pdf>
