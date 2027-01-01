# DSV highliner — 01.01.2027, desktop

## S1 — A stranger's line, posted in a group: done
- Expected a chart and sales talk → opened the link → a 494 m line in 3D with profile and eight figures. One sentence below them says the height data can be years old and that access, protection and anchors are not checked. (shots/dsv-highliner-1.png)
- Wanted to know where the 5 % sag comes from → clicked "?" at "Falltiefe" → "Rigg-Rechner" with webbing, tension, weight, and an admission of which values are measured. (shots/dsv-highliner-2.png)
- Looked for the data source → clicked "i" → "Daten" names the 1 m laser scans of the state survey offices; "Nicht in den Daten" lists ownership, protection, whether tree or rock holds. (shots/dsv-highliner-3.png)

## S2 — Does it know my ground?: done (verdict: a hint at best)
- Expected a long pan → used the search box instead, "Bad Urach", Enter → there at once. The 494 m panel from the other end of Germany stayed open. (shots/dsv-highliner-6.png)
- No lines on the map → switched on "Potenzielle Lines" → "4.563 hier", whole valleys solid green while the pointer was still on the switch, thin lines after moving away. Nothing stands out. (shots/dsv-highliner-7.png, shots/dsv-highliner-8.png)
- Opened "Filter", set trees to 4 % → 491 lines, much better. (shots/dsv-highliner-9.png)
- Zoomed to the cliffs west of Bad Urach, opened four lines → 18 %, 6 %, 15 % and 4 % "Durch Bäume" despite the 4 % filter; 412 to 492 m long. Only the last, 462 m with 95 m of air, looked worth a thought. (shots/dsv-highliner-11.png to shots/dsv-highliner-14.png)
- Limited the length to 93 m → "2 hier", none to be seen until both panels were closed; then found one in the bottom right corner. Stopped there. (shots/dsv-highliner-15.png, shots/dsv-highliner-16.png)

## S3 — The trust test: a line they have already walked: done
- Expected to hunt for the function → "Line planen" is the big green button, and it then says "Punkt A auf der Karte antippen", then "Punkt B" → two clicks, 193 m. (shots/dsv-highliner-17.png, shots/dsv-highliner-18.png)
- The line ran through the ground, so switched to "Relief" to find the cliff edge → blurred, no rock edges to aim at. (shots/dsv-highliner-19.png)
- Dragged both anchors → figures followed, 84 m, 40.9 m height difference flagged in red. (shots/dsv-highliner-20.png)
- Pressed "optimieren" hoping it would snap to the rock → 112 m, perfectly level, straight through a hill. (shots/dsv-highliner-21.png)
- Limit of this test: the anchors were set on plausible rock spurs near Bad Urach, not on a documented line, so agreement with a remembered length was not tested.

## S5 — Just the bare link to the tool: done
- Expected an empty map → an introduction with three columns; "Zoom hinein und klick auf eine Line" is the first move. (shots/dsv-highliner-22.png)
- Closed it → all of Germany red and beige, "~890.000 hier". That says nothing about where to look. (shots/dsv-highliner-23.png)
- Opened "Öffentliche Lines (51)" instead → a list of real events and spots; picked "Hohnstein, August 2019" → text with sources, "laut Berichten 360 m lang und 110 m hoch", ends may be off by about 10 m. (shots/dsv-highliner-24.png, shots/dsv-highliner-25.png)
- Opened the line → 358 m, 102.6 m of air. Close to the reports. (shots/dsv-highliner-26.png)

## Findings
### F1 — "optimieren" puts the line through a hill and does not warn
- **Type:** friction
- **Observed:** Draft of 84 m near 48.4951, 9.3486 (41 m height difference). Pressed "optimieren" once, looked 10 s later: 112 m, "Höhenunterschied 0,0 m", but the profile shows the line inside the ground for most of its length. "No-Fall-Zonen 110 m" has no warning mark; only "Durch Bäume 100 %" is red. No message says that nothing good was found.
- **Expected:** A rideable line nearby, or a plain "nothing better here". A line through rock should be the first thing marked red.
- **Quote:** "It levelled my anchors by drilling through the mountain. And that's the optimised one?"
- **Evidence:** shots/dsv-highliner-20.png, shots/dsv-highliner-21.png

### F2 — Lines that pass the tree filter still run through trees
- **Type:** friction
- **Observed:** With "≤ 4 % in Bäumen" set, four opened lines measured 18 %, 6 %, 15 % and 4 %, up to 19.7 m below the treetops. The reason (filter uses an estimate) is in small text at the bottom of the filter panel.
- **Expected:** A filter for 4 % yields lines at about 4 %. On wooded ground this is the filter that matters.
- **Quote:** "I asked for no trees and the first one I open is twenty metres down in the forest."
- **Evidence:** shots/dsv-highliner-11.png, shots/dsv-highliner-12.png, shots/dsv-highliner-13.png, shots/dsv-highliner-14.png

### F3 — Thousands of lines, and nothing tells the good ones apart
- **Type:** friction
- **Observed:** Around Bad Urach "4.563 hier", almost all the same green. No legend for green, yellow, orange and grey. "Min. Score" has no explanation of what the score is made of beyond "Bäume zählen nur im Score".
- **Expected:** A few that stand out, or a word on what green and the score mean.
- **Quote:** "You've painted the whole Alb green. I knew there were valleys here."
- **Evidence:** shots/dsv-highliner-7.png, shots/dsv-highliner-8.png

### F4 — "Relief" is too blurred here to find a cliff edge
- **Type:** friction
- **Observed:** At the cliffs west of Bad Urach, zoomed in for placing anchors, "Relief" shows soft grey shapes and solid black shadow. It was the same minutes later. The quarry in S1 was crisp, and the introduction speaks of 1 m laser scans.
- **Expected:** Rock edges sharp enough to put an anchor on the right block.
- **Quote:** "One-metre laser data, you say. I can't even see the rock I'd be standing on."
- **Evidence:** shots/dsv-highliner-19.png, compare shots/dsv-highliner-4.png

### F5 — "Durch Bäume: nicht gemessen" under a profile full of trees
- **Type:** confusion
- **Observed:** The hand-placed 193 m line shows "Durch Bäume — nicht gemessen", while the profile above it draws trees along the whole line. After moving the anchors the same tile said 100 %.
- **Expected:** The tile to agree with the drawing, or to say that the line is in the ground.
- **Quote:** "Not measured? You've just drawn me the forest."
- **Evidence:** shots/dsv-highliner-18.png

### F6 — "Über …" tiles mix height and length
- **Type:** confusion
- **Observed:** On the Hockstein line, "Über einem Weg 35,3 m" (bei 335 m) reads as height above the path, "Über Wasser 5 m" and "Über Gebäuden 13 m" apparently as length along the line. Nothing on the tiles says which.
- **Expected:** The same wording to mean the same thing. Five metres above water would be a serious number.
- **Quote:** "Five metres above the water, with a hundred metres of air? Ah. Five metres of river. Say so."
- **Evidence:** shots/dsv-highliner-26.png

### F7 — The count "hier" includes lines that cannot be seen
- **Type:** confusion
- **Observed:** With a line open and the filter open, "2 hier" and no line visible. After closing both panels one was visible in the bottom right corner; the second was not found. At "77 hier" clearly fewer lines were drawn.
- **Expected:** To see as many lines as the number says, or to be told where they are.
- **Quote:** "Two here. Where?"
- **Evidence:** shots/dsv-highliner-10.png, shots/dsv-highliner-15.png, shots/dsv-highliner-16.png

### F8 — Two values for the smallest clearance
- **Type:** confusion
- **Observed:** On the shared 494 m line the tile "Kleinster Abstand" says 3,7 m, the label in the profile 3,8 m.
- **Expected:** One number. This person is checking whether the figures can be trusted.
- **Quote:** "Ten centimetres don't matter. Two answers to one question do."
- **Evidence:** shots/dsv-highliner-1.png

## Went well
- The introduction names the data source and, in its own box, what is not in the data: ownership, protection, whether tree or rock holds.
- The caveat below the figures is there on every opened line.
- The "Rigg-Rechner" speaks a rigger's language and says which values are measured and which are pieced together.
- Place search took the map to Bad Urach in one step.
- "Line planen" guides through both anchors on the button itself; dragging an anchor updates the figures.
- While heights load, the panel says "Ihre Höhe ist geraten, nicht gemessen".
- The public lines are the strongest argument: Hockstein measured 358 m and 102.6 m against 360 m and 110 m in the reports, with sources linked.
