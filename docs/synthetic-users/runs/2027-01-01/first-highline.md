# First-highline longliner — 01.01.2027, Pixel 7

## S1 — Anything near me at all: done
- Expected a map → got a text window "Highline Finder" first. Skimmed "Lines entdecken", closed it. (shots/first-highline-1.png)
- Expected something for my area → whole of Germany in red, "~890.000 hier". The search field at the top is the obvious first move. (shots/first-highline-2.png)
- Typed "Göttingen" (stand-in for the home town), picked the first suggestion → map jumped there, "~5.200 hier". (shots/first-highline-4.png)
- Zoomed into a red blob for a while until single lines in green, yellow and orange appeared. No idea what the colours mean. (shots/first-highline-6.png)
- Tapped a green one → profile opened: 488 m. Five times my webbing. The panel also covers the place on the map where the line is. (shots/first-highline-7.png)
- I have a specific line and know it is south-east of Göttingen. It is not one I can rig.

## S2 — What is in the bag: done
- Expected a length setting under "Filter" → there it is: "Länge 50–500 m", one track, two clearly visible handles. (shots/first-highline-8.png)
- Dragged the right handle left → moved at the first try, landed on 84 m, count fell from 394 to 67. (shots/first-highline-9.png)
- Second drag to get to 100 → 98 m. Good enough. 99 lines left in the same view, "Filter" now carries a 1. (shots/first-highline-10.png)
- Surprise: almost everything left is yellow or orange, the green ones were mostly the long ones. Zoomed in, a few short green ones exist. (shots/first-highline-11.png)
- Tapped a short green one → 52 m, 20,2 m of air. That is exactly what I wanted. (shots/first-highline-12.png)

## S4 — What is at the two ends: partly
- Expected a word about the anchors → "Rigghöhe A 1,5 m, Boden auf 236,2 m" plus coordinates, the same for B. Below: "Zugang, Schutzgebiete und Anker sind nicht geprüft." Honest, but not an answer. (shots/first-highline-13.png)
- "Vollbild" → 3D view with trees all around. Nice, but the line is small and labels cover much of the picture. Zoomed in, still just green columns. (shots/first-highline-14.png, shots/first-highline-15.png)
- Tapped the profile next to A and next to B, hoping for the tree height → "2,1 m über Boden, Boden auf 235,4 m, 2,1 m innerhalb ±0,2 m". Nothing about the trees drawn at that spot. (shots/first-highline-16.png, shots/first-highline-17.png)
- "Ortho" → had to drag the map first, since the line was under the panel. Zoomed in: woods at both ends. (shots/first-highline-19.png, shots/first-highline-20.png)
- "OSM" and two taps on minus → forest tracks close by, but the line had slid under the panel again. (shots/first-highline-21.png)
- What I can say: forest at both ends, trees at the ends look roughly 10 m or more from the axis of the profile, a track is near. What I cannot say: whether there is a trunk worth slinging.

## S5 — Showing it to someone who knows: done (as far as testable)
- "teilen" is at the top, pressed it → saw nothing. Looked again about two seconds later, still nothing. (shots/first-highline-22.png)
- Pressed again and looked at once → the button itself says "kopiert" for a moment. (shots/first-highline-23.png)
- Opened the address of the page in a fresh browser, as the other person would → straight to the 52 m line with profile and numbers, no intro window in the way. (shots/first-highline-24.png)
- The line is not visible on that map, it is behind the panel. The profile is convincing, the "where" is not.
- Test limits: no share sheet here, and the copied text was not pasted; the link opened was the one in the address bar.

## Findings
### F1 — The opened line is hidden behind its own panel
- **Type:** friction
- **Observed:** Tapping a line in the lower half of the map opens the profile panel over it; the map does not move. Seen with the 488 m and the 52 m line. After dragging the line into the free strip and pressing "Verkleinern" twice, it was under the panel again. The link shared from that state opens with the line hidden for the recipient too.
- **Expected:** The selected line stays visible above the panel, above all for the person who gets the link and has never seen the place.
- **Quote:** "Nice profile. And where is it now? It was there a second ago."
- **Evidence:** shots/first-highline-12.png, shots/first-highline-21.png, shots/first-highline-24.png

### F2 — Nothing in words or numbers about the trees at the anchors
- **Type:** friction
- **Observed:** The cards "Rigghöhe A" and "Rigghöhe B" give rig height, ground elevation and coordinates. Tapping the profile beside A or B shows only "über Boden", "Boden auf" and "innerhalb ±", although green trees are drawn at that spot. The tree height has to be estimated from the axis (213 / 235 / 257).
- **Expected:** At least the height of the trees at each end, since the green area in the profile shows that the tool has it.
- **Quote:** "I can see there's green at both ends. Is that a beech or a bush? That's the first thing I'll be asked."
- **Evidence:** shots/first-highline-13.png, shots/first-highline-16.png, shots/first-highline-17.png

### F3 — Line colours are not explained, and short lines mostly get the lesser-looking ones
- **Type:** confusion
- **Observed:** Lines are green, yellow or orange. Neither the map, the opened line nor the filter panel says what that means; the filter has "Min. Score" without saying what goes into it or linking it to the colours. With the limit at 98 m the view went from many green lines to almost only yellow and orange.
- **Expected:** A word on what green means, so it is clear whether orange is a warning or just "shorter".
- **Quote:** "So everything I can rig is orange. Is that dangerous, or just not impressive enough?"
- **Evidence:** shots/first-highline-6.png, shots/first-highline-10.png

### F4 — "kopiert" is easy to miss
- **Type:** friction
- **Observed:** The only feedback after pressing "teilen" is the button's own label changing to "kopiert". It was gone in a screenshot taken roughly two seconds later; the first press looked as if nothing had happened. On a real phone a share sheet may appear instead; that could not be tested here.
- **Expected:** A confirmation that stays long enough to be read, not under the thumb that pressed it.
- **Quote:** "Did that do anything? I'll press it again."
- **Evidence:** shots/first-highline-22.png, shots/first-highline-23.png

### F5 — The first line opened is one that cannot be rigged
- **Type:** friction
- **Observed:** Nothing on the way from the intro window to the first tapped line mentions length. The intro says "Zoom hinein und klick auf eine Line". The result was 488 m, and the length limit is only found after opening "Filter".
- **Expected:** A hint that lines can be limited to the webbing one owns, before tapping through them.
- **Quote:** "488 metres. Right. So this isn't for people like me?"
- **Evidence:** shots/first-highline-1.png, shots/first-highline-7.png

## Went well
- The place search is the obvious first move on the opening map, and the first suggestion was the right one.
- The upper handle of "Länge" is visible and could be dragged at the first try; the live label and the count show the effect. (Dragged with an emulated pointer, not a real thumb.)
- 99 lines of up to 98 m in one view: short lines are plentiful.
- The profile with "20,2 m Luft" and the 16 % "Durch Bäume" warning is understood without help.
- "Ortho" and "OSM" are one tap away and answer "forest or field" and "is there a track".
- The link opens directly on the line with all numbers, without the intro window.
- The tool says plainly that access, protected areas and anchors are not checked.
