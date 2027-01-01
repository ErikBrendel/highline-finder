# Visiting highliner — 01.01.2027, Pixel 7

## S1 — Three days near Garmisch: partly
- Expected a map of spots like Slackmap. Got an intro in English first (shots/visiting-highliner-1.png). Clear: "Potential lines" are computed and unchecked, "Public lines" were really rigged.
- Searched "Garmisch", took the second hit. Red everywhere, "~31,000 here" (shots/visiting-highliner-3.png). Too many.
- Opened "filters" expecting length and walk-in. Length is there, nothing about road or walk (shots/visiting-highliner-4.png). Set length to 177 m, min score 62, max canopy blocked 7 %: ~2,700 in view (shots/visiting-highliner-5.png).
- Zoomed to the edge of town, chose a line by the road at Rieß: 54 m, "Through trees 87 %" although I had asked for at most 7 % (shots/visiting-highliner-10.png). Second one near Hausbergbahn: 151 m, 41 % (shots/visiting-highliner-13.png).
- Looked in "Public lines (51)" for a known spot. Nearest is Wendelstein, 74 km away and 476 m long (shots/visiting-highliner-14.png).
- Tightened to score 74 and canopy 0 %: 48 left around town (shots/visiting-highliner-16.png). Panned to the gorge at Vordergraseck.
- Tapped a line across the gorge: "not measured yet" first, seconds later 175 m, 104.4 m air, 8 % through trees (shots/visiting-highliner-18.png, shots/visiting-highliner-19.png). That is a candidate.
- Walk: no figure. By eye against the 500 m scale bar, somewhere over 1 km from the Eckbauer valley station. Whether I can drive closer, I cannot tell.
- About 25 actions; one candidate, walk only guessed. One long hang of the test browser between two steps is not counted against the product.

## S2 — Are we allowed to?: gave up
- Continued with the 175 m line over the gorge. Expected a note on protection or a contact. Scrolled the panel to the end: "From elevation data, which may be years old. Access, protection and anchors are not checked." (shots/visiting-highliner-20.png). It does show "Over a path 99.8 m" and "Over buildings 12 m", so I know people are below.
- "full view": a 3D picture and the same figures, nothing on rules (shots/visiting-highliner-21.png).
- "i" button, "Data" section: "Not in the data: who owns the ground, whether it is protected [...] Access, permission and the judgement to rig stay with you." (shots/visiting-highliner-22.png). Honest, but no hint whom to ask.
- Tried the nearest really rigged spot, "Wendelstein, September 2020", hoping for a name or a link to whoever rigged it. Only 3D and figures (shots/visiting-highliner-24.png, shots/visiting-highliner-26.png).
- Stopped. Back to Slackmap and a message to a local.

## S3 — And at home?: done (understood why not)
- Searched "Ogrodzieniec": "No place of that name in Germany." (shots/visiting-highliner-27.png). So probably Germany only.
- The field also takes coordinates, so pasted the castle's. Map went there and said "Nothing to measure here. Every height this tool reads comes from a German state survey, so outside Germany there is nothing to fetch." (shots/visiting-highliner-28.png). Clear.
- "Plan a line" was still green, so tried anyway. Got 154 m and a red box "No elevation for 100 % of this line"; the height figures are dashes, nothing made up (shots/visiting-highliner-29.png).
- Back to the rangefinder. Some steps hung for minutes in the test setup; not counted against the product.

## Findings
### F1 — No walk-in or road distance, neither as filter nor on the line
- **Type:** blocker
- **Observed:** "filters" offers fall depth, min score, length, min exposure, max canopy blocked and max offlevel. The panel of an open line has no distance to a road, parking or path either. The walk to the 175 m line could only be guessed against the "500 m" scale bar.
- **Expected:** A rough distance to the nearest road, since with three days and heavy gear the walk decides which line is worth a visit.
- **Quote:** "Nice line, but is it ten minutes from the car or two hours? That's the first thing I ask at home."
- **Evidence:** shots/visiting-highliner-4.png, shots/visiting-highliner-20.png

### F2 — Lines that pass "Max canopy blocked 7 %" open with 87 % and 41 % through trees
- **Type:** friction
- **Observed:** With "Max canopy blocked, estimated" at 7 %, the line at Rieß opened with "Through trees 87 %" and the one near Hausbergbahn with "41 %". At 0 %, the gorge line showed 8 %. The small print under the filters says the estimate "can turn out worse".
- **Expected:** A filter that roughly holds. Two of three opened lines were useless, and each had to be found, zoomed to and tapped first.
- **Quote:** "I said seven percent. This one is completely in the forest."
- **Evidence:** shots/visiting-highliner-5.png, shots/visiting-highliner-10.png, shots/visiting-highliner-13.png

### F3 — Nobody to ask about permission
- **Type:** blocker
- **Observed:** The panel ends with "Access, protection and anchors are not checked." and the "i" dialog says permission "stay[s] with you". Neither names a club, an authority or any next step. The public spot "Wendelstein, September 2020" shows no source, link or contact.
- **Expected:** At least one pointer to a local group or the kind of office to ask, because a foreigner does not know who that is in Germany.
- **Quote:** "OK, you don't know. But who does?"
- **Evidence:** shots/visiting-highliner-20.png, shots/visiting-highliner-22.png, shots/visiting-highliner-26.png

### F4 — Thousands of equal lines, no list and no order
- **Type:** friction
- **Observed:** After searching Garmisch-Partenkirchen the map is a red and yellow area with "~31,000 here". Three filters still leave "~2,700 here". Single lines appear only after zooming in, as thin green strokes that look alike; there is no list of the best ones in view.
- **Expected:** A handful of best matches near the searched place. Only tightening to score 74 and canopy 0 % brought it to 48.
- **Quote:** "Thirty-one thousand lines. Great, which one?"
- **Evidence:** shots/visiting-highliner-3.png, shots/visiting-highliner-5.png, shots/visiting-highliner-7.png

### F5 — The opened line disappears under its own panel
- **Type:** friction
- **Observed:** Tapping a line in the lower half of the phone screen opens the panel over that half, and the map does not move. The tapped line is then covered, in all three cases tried. The controls fill much of the upper half.
- **Expected:** The map shifts so the line stays visible beside its surroundings, which are needed to judge the access.
- **Quote:** "Where did my line go?"
- **Evidence:** shots/visiting-highliner-10.png, shots/visiting-highliner-13.png, shots/visiting-highliner-19.png

### F6 — "not measured yet" on a line in Poland that can never be measured
- **Type:** confusion
- **Observed:** A line drawn at Ogrodzieniec castle is headed "not measured yet", and its box says the elevation "could not be loaded, or it lies outside Germany". The clear "Nothing to measure here" message on the map is mostly covered by the panel.
- **Expected:** A plain "outside Germany" on the line itself. "yet" sounds like waiting helps.
- **Quote:** "Yet? So do I wait, or is it just not going to happen?"
- **Evidence:** shots/visiting-highliner-29.png

## Went well
- English interface with a Polish browser; no German needed to operate it.
- The intro separates computed "Potential lines" from really rigged "Public lines" in two sentences.
- The gorge line: length, 104.4 m air, trees, path and buildings below, in one panel, with a convincing 3D view.
- While loading, the panel says its height is "a guess, not a measurement".
- Outside Germany the map says plainly why there is nothing, and no height is invented.
- "Public lines" shows the distance to each spot, so it was clear at once that none is near Garmisch.
