# First-highline longliner — 2026-12-30, Pixel 7
## S1 — Anything near me at all: done
- Expected a map; got a long text dialog first (shots/first-highline-1.png). Read the first section, closed it.
- Whole of Germany, mostly covered in heat, "~890,000 here" (shots/first-highline-2.png). "Find a place" was the obvious first move.
- Typed "Berlin", first suggestion was right, and the map landed on Berlin plus surroundings, "~1,400 here" (shots/first-highline-4.png). Exactly my hour's radius. Worked well.
- Went for the brightest spot, near Erkner. Single lines appeared after more zooming: the Rüdersdorf quarry (shots/first-highline-7.png).
- Tapped a line: 268 m, with a profile (shots/first-highline-8.png). I know where it is, but it is far longer than my webbing.
## S2 — What is in the bag: done
- "filters" was easy to find; "Length 50–500 m" with two handles (shots/first-highline-9.png). Dragged the right handle: it moved on the first try, overshot to 84 m, second drag gave 98 m. The count went 52 -> 4 while dragging, and a "1" badge shows the filter is on (shots/first-highline-10.png).
- While the filters are open they cover nearly the whole map; I had to fold them to see what was left.
- Back to Berlin: "~240 here", and the heat only shows lines that fit (shots/first-highline-13.png). That is the shortlist I wanted.
- Picked the spot in the city: lines over the Teltowkanal near Tempelhofer Feld (shots/first-highline-14.png, -15.png). Tapped one: 83 m.
- Surprise: "full view" opened a second long text dialog (shots/first-highline-17.png), and at the bottom a red box says the line "Breaks a hard limit" (shots/first-highline-20.png).
- Went back to "filters" to drop such lines: "Min exposure (air below)" first jumped to 53 m and "0 here", second try gave 11 m. Berlin overview: "~180 here". Still plenty.
## S4 — What is at the two ends: partly
- The canal line was out (see F1), so I opened another: 68 m across the corner of the "Sandgrube Im Jagen 86" in Grunewald, "Clears every hard limit this tool checks" (shots/first-highline-26.png).
- Looked for what I tie to. The panel says "Anchors: ground to ground", "Ground A / B 52.5 / 52.9 m", "Rig height A / B +1.5 / +1.1 m". Nothing about trees at the ends.
- 3D with trees on: A and B stand at the edge of a wood, trees all around, sizes not readable (shots/first-highline-29.png). The trees were off at first because I had switched them off on the line before; it remembers that.
- Closed the line, switched the map to "Ortho": dense wood behind both ends (shots/first-highline-30.png). OSM shows paths around the pit (shots/first-highline-25.png), so both ends look reachable on foot. This answered more than the panel did.
- The coordinates of A and B are links, one per end. Good to send to someone.
- Result: I can say "ground at the rim, wood behind both ends, a path nearby". I cannot say whether there is a slingable tree within reach, or how thick. The middle is full of trees too (22 % blocked).

## Findings
### F1 — A line that fits my webbing turns out to be "no highline", in red, at the very bottom
- **Type:** confusion
- **Observed:** With only the length filter set (50–98 m), the map offered an 83 m line over the Teltowkanal. Its panel ends with a red box: "Breaks a hard limit: never more than 9.2 m off the ground, under the 10 m that makes it a highline". On the phone this is below the fold; the header just says "9 m air". "Min exposure" stands at 0 m, so such lines are shown by default.
- **Expected:** What the tool offers as a found line passes the tool's own hard limits, or says so on the first screen of the panel.
- **Quote:** "You found it for me, and then you tell me it doesn't count?"
- **Evidence:** shots/first-highline-16.png, shots/first-highline-20.png, shots/first-highline-22.png
### F2 — Nothing says whether there is a tree to sling at either end
- **Type:** friction
- **Observed:** The panel gives "Anchors: ground to ground", ground heights and rig heights. Tree cover is only reported along the span ("Min canopy clearance", "Canopy blocked"). To learn there is wood behind both ends I had to open the 3D view, close the line and switch the map to "Ortho". Tree height near the anchors appears nowhere as a figure.
- **Expected:** Per end, something like "trees within 10 m, about 15 m tall", or a plain statement that this is unknown. That is the first thing an experienced rigger will ask.
- **Quote:** "Ground to ground, okay, but what do I tie to?"
- **Evidence:** shots/first-highline-22.png, shots/first-highline-29.png, shots/first-highline-30.png
### F3 — The panel covers the line I just tapped
- **Type:** friction
- **Observed:** The panel takes the lower half of the screen (from about y 390 of 839). All three lines I tapped were in that half; the map did not move, so the line and its A/B markers were hidden behind the panel.
- **Expected:** The map shifts so the tapped line stays visible above the panel.
- **Quote:** "Which one did I tap? It's gone."
- **Evidence:** shots/first-highline-15.png then -16.png; shots/first-highline-25.png then -26.png
### F4 — "Min exposure" is too coarse for small lines
- **Type:** friction
- **Observed:** A 43 px drag set "Min exposure (air below)" to 53 m and "0 here". 10–11 m, the value that matters for short lines, sits about 9 px from the left stop. The second try hit 11 m (with a mouse; a thumb is worse).
- **Expected:** Fine steps at the low end.
- **Quote:** "I want ten metres, not fifty."
- **Evidence:** shots/first-highline-23.png
### F5 — Fall depth is 5.0 % in the filters and 7.5 % in the full view
- **Type:** confusion
- **Observed:** Same label "Fall depth": the filter panel says "5.0 % of span", the full view of either line said "7.5 % of span". I had changed neither.
- **Expected:** One value, or a word on why they differ.
- **Quote:** "So which one is it?"
- **Evidence:** shots/first-highline-23.png, shots/first-highline-27.png
### F6 — Two full-screen texts before I see anything
- **Type:** friction
- **Observed:** The first visit opens a dialog longer than the screen; the first "full view" opens a second one. Each closes with one tap, and the second did not return on the next line.
- **Expected:** Two or three sentences, the rest behind the "i".
- **Quote:** "I'm on the train, I'll just close this."
- **Evidence:** shots/first-highline-1.png, shots/first-highline-17.png
