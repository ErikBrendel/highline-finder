# DSV highliner — 2026-12-30, desktop 1440x900

Home ground: edge of the Swabian Alb, Bad Urach / Reutlingen.

## S5 — Just the bare link to the tool: done
- Expected a pitch or a sign-up; got an info dialog that says what it is in one sentence and "Computed, not checked. Nobody has looked at them." Good, that is honest. (shots/dsv-highliner-1.png)
- Scrolled to "The data", clicked Baden-Württemberg: canopy "measured", roofs measured, aerial "20 cm or better", hillshade only "5 m, basemap.de". That is the answer I wanted before trusting a number. (shots/dsv-highliner-2.png)
- Closed it. Heat over Germany, "~890,000 here". The south is one cream-coloured block, so it gives no hint where to look down there. (shots/dsv-highliner-3.png)
- "Zoom in for the lines" from the dialog was the first move. Wheel-zoomed on Saxony; closer in, the heat does pick out Sächsische Schweiz. (shots/dsv-highliner-5.png, -6.png)
- Clicked a line at the Affensteine: 422 m, 80 m air, clean profile between two towers, 0 % canopy. Looks like a real highline. The box says protection is mine to find out; it does not say this is national park. (shots/dsv-highliner-8.png)

## S2 — Does it know my ground?: done
- Typed "Bad Urach", first hit, there at once. 4,558 lines; every valley edge is a green comb and none stands out. (shots/dsv-highliner-10.png)
- Opened "filters". "Fall depth ?" opens a rig calculator with Y2K, pretension, leash fall, backup fall. Whoever built this rigs. Trust up. (shots/dsv-highliner-11.png, -12.png)
- Length 50-181 m, min exposure 26 m, max canopy blocked 0 %: 4,558 became 37. Now it is a list I would look through. (shots/dsv-highliner-15.png)
- Zoomed to Hohenwittlingen: 6 lines, several from rock head to rock head above the Erms valley. Sensible places. (shots/dsv-highliner-16.png)
- Opened three. All three run through trees (24 %, 36 %, 36 % blocked) although I asked for 0 %, and one has 24 m air although I asked for 26. (shots/dsv-highliner-20.png, -18.png, -19.png)
- Verdict: the places are worth something, the filter is not to be believed.

## S3 — The trust test: a line they have already walked: done
- Limit of this test: the simulated tester has no real rigged line with a known length, so "agrees with me" was judged on plausibility only.
- Searched "Rutschenfelsen", Enter, right there. With my filters exactly one found line is left, across the bend of the cliff. That is where I would rig too. (shots/dsv-highliner-21.png)
- Ortho to find the rim: a blurred green smear, not usable. (shots/dsv-highliner-23.png, -29.png). Hillshade shows the rim clearly. (shots/dsv-highliner-24.png)
- "Plan a line", button turned into "Tap the map for point A", two clicks, done. No searching at all.
- While loading: a red "Breaks a hard limit: intersects the ground". Once loaded: "Clears every hard limit this tool checks." (shots/dsv-highliner-26.png, -27.png)
- Result: 169 m, 67.5 m air, ground 753.1 / 754.0 m, 132 of 169 m walkable. "optimise" pulled it to 163 m. Plausible for that cliff.
- Opened the found line beside it: 127 m, 66 m air, 30 % canopy blocked, again with the filter at 0 %. (shots/dsv-highliner-30.png)

## Findings
### F1 — "Max canopy blocked 0 %" shows lines that are 24-36 % blocked
- **Type:** friction
- **Observed:** Filters at Length 50-181 m, Min exposure 26 m, Max canopy blocked 0 %. All four found lines opened under them read "Canopy blocked" 24 %, 36 %, 36 % and 30 % in red. The 96 m line also reads "24.4 m" exposure, below the 26 m asked for.
- **Expected:** The number in the panel obeys the filter, since both carry the same name.
- **Quote:** "I said no trees. Every single one you show me goes through trees. So which of your numbers do I believe?"
- **Evidence:** shots/dsv-highliner-18.png, shots/dsv-highliner-19.png, shots/dsv-highliner-20.png, shots/dsv-highliner-30.png

### F2 — "Clears every hard limit this tool checks" under red canopy figures
- **Type:** confusion
- **Observed:** The panel closes with that sentence while "Min canopy clearance -10.6 m" and "Canopy blocked 36 %" stand above it in red. That canopy is not a hard limit is only said at the bottom of the filters.
- **Expected:** The closing verdict mentions the trees.
- **Quote:** "Ten metres deep in the treetops, and it tells me everything is clear."
- **Evidence:** shots/dsv-highliner-19.png

### F3 — A red false alarm while the line is still loading
- **Type:** confusion
- **Observed:** About 10 s after placing both anchors: "Its height is a guess, not a measurement", and below it in red "Breaks a hard limit: intersects the ground". A few seconds later the same line "Clears every hard limit".
- **Expected:** No verdict before the measurement is in.
- **Quote:** "I know that cliff. For a moment I thought: so it is rubbish after all."
- **Evidence:** shots/dsv-highliner-26.png, shots/dsv-highliner-27.png

### F4 — "Ortho" at the Rutschenfelsen is a blur
- **Type:** friction
- **Observed:** At the 50 m scale the imagery stayed blurred after more than 16 s, and again on a second try minutes later. The info dialog promises "20 cm or better" for Baden-Württemberg. No message on screen. Seen at this one spot only; cause unknown.
- **Expected:** To see the rock edge and trees to set an anchor on.
- **Quote:** "20 centimetres? I cannot even see the cliff."
- **Evidence:** shots/dsv-highliner-23.png, shots/dsv-highliner-29.png, shots/dsv-highliner-2.png

### F5 — Unfiltered, the home ground is a green comb
- **Type:** friction
- **Observed:** Around Bad Urach "4,558 here", nearly all the same green along every valley edge. It took three filter sliders to get to 37. On the opening map the whole south is one saturated cream area.
- **Expected:** A few lines that stand out as the best ones.
- **Quote:** "Yes, the Alb has edges. I knew that."
- **Evidence:** shots/dsv-highliner-10.png, shots/dsv-highliner-3.png

### F6 — Line colours and "Min score" are not explained
- **Type:** confusion
- **Observed:** Lines are green, yellow and orange with no legend on the map, in the filters or in the info dialog. "Min score" 0 has no explanation, and an opened line shows no score.
- **Expected:** To learn what makes a line green, before trusting green.
- **Quote:** "Score of what? Green according to whom?"
- **Evidence:** shots/dsv-highliner-6.png, shots/dsv-highliner-11.png

### F7 — "Fall depth 5.0 % of span" does not match the opened lines
- **Type:** confusion
- **Observed:** The filter text says it "draws the others at it" (5.0 %). Opened lines show 6.7 m on 96 m (7 %) and 9.2 m on 153 m (6 %).
- **Expected:** The same percentage in both places, or a word on why not.
- **Quote:** "Five percent here, seven there. Which one did you check the ground with?"
- **Evidence:** shots/dsv-highliner-18.png, shots/dsv-highliner-20.png
