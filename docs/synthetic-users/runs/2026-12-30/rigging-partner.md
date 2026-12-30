# Rigging partner — 2026-12-30, iPhone 15

## S1 — A line lands in the group chat: done (answer: no)
- Tapped the link, expected the line. Got a page of text over it ("One span, measured against the public survey…"). Closed it. `shots/rigging-partner-1.png`
- Then very good: "494 m", a 3D picture with the line across a big pit, profile with "72.3 m air". Understood within seconds, no learning needed. `shots/rigging-partner-2.png`
- Scrolled: "Min terrain clearance 4.1 m", "Canopy blocked 0 %", "Offlevel 0.1 m", "Anchors: ground to ground". Everyday words. "Clears every hard limit this tool checks." `shots/rigging-partner-3.png`, `shots/rigging-partner-4.png`
- The terraces look like an open-cast mine, but nothing on the screen names a place. Tapped "close" to reach the map. `shots/rigging-partner-4.png`
- A second, different text box opened, wider than the phone, its close button off the right edge. Tapping beside it closed it. `shots/rigging-partner-5.png`, `shots/rigging-partner-6.png`, `shots/rigging-partner-7.png`
- Map: "B 97". Zoomed out twice, got "Grabko", half hidden behind the buttons, and the line itself was now behind the panel. `shots/rigging-partner-8.png`
- Switched to OSM to see if it says what the pit is. In the visible strip it does not. `shots/rigging-partner-9.png`
- Verdict: no. What decided it: I know the area, and this is the Jänschwalde lignite mine. That came from my head, not from the page.

## S4 — From the link to the ground: partly
Would not really drive there after the no in S1; tried it as if the answer had been yes. Continued from S1 (zoomed out twice, map on OSM).
- Coordinates of both ends are at the bottom of the panel, readable: "A 51.878091, 14.570324 — B 51.882180, 14.567524". Good, that alone could be typed or copied into a maps app. `shots/rigging-partner-9.png`
- Tapped the A coordinates, expected a maps app. Nothing visible happened. This emulation has no maps app, so that proves nothing about a real iPhone. `shots/rigging-partner-10.png`
- Tapped "Google Maps ↗". After Google's own cookie and app pages: a satellite view of the area, no pin, neither anchor marked. `shots/rigging-partner-12.png`, `shots/rigging-partner-13.png`
- That view did show at one glance what the pit is: a huge bare mine between Jänschwalde-Ost, Grießen and Taubendorf.
- Outcome: a position is there to copy, but neither tap gave me a marked destination here.

## Findings
### F1 — The second text box is wider than the phone, its close button is off-screen
- **Type:** friction
- **Observed:** Open the shared link, "close" the first box, then "close" the full view. A second "Highline Finder" box ("Highlines all over Germany, found by a program…") opens; its text is cut at the right edge and no close button is visible. Same in two fresh sessions. Tapping the narrow strip left of the box closes it.
- **Expected:** A box that fits the phone, with a way out, like the first one.
- **Quote:** "Where do I close this? Half the sentences are missing."
- **Evidence:** shots/rigging-partner-6.png, shots/rigging-partner-14.png

### F2 — Nothing on the line's page says where it is or that it lies in an open-cast mine
- **Type:** confusion
- **Observed:** The full view has no place name. It says "Computed, not checked" and "Clears every hard limit this tool checks." The ends are in the Jänschwalde lignite mine. On the map, after two zoom-outs, only "Grabko" and "B 97" helped; the word "mine" appeared nowhere I looked. I knew it from local knowledge; the "Google Maps" satellite view shows it plainly.
- **Expected:** The nearest village, and a hint that this is a mine, because that decides yes or no before any number does.
- **Quote:** "72 metres of air, great. It's the Tagebau. Did you look at where this is?"
- **Evidence:** shots/rigging-partner-2.png, shots/rigging-partner-4.png, shots/rigging-partner-8.png, shots/rigging-partner-13.png

### F3 — "Google Maps ↗" opens the area, not the line
- **Type:** friction
- **Observed:** The button opens Google Maps at the current map centre and zoom, without a pin for A, B or the line.
- **Expected:** A marked point to navigate to, since a line was open.
- **Quote:** "Nice satellite picture. And where in there is the line?"
- **Evidence:** shots/rigging-partner-13.png

### F4 — A page of text stands in front of the shared line
- **Type:** friction
- **Observed:** The first thing after tapping the link is the "Highline Finder" box covering nearly the whole screen; the line is only visible after "close". A second, different box follows on leaving the full view (F1).
- **Expected:** The line first; that is what the chat message was about.
- **Quote:** "I was asked what I think of a line, not to read a manual."
- **Evidence:** shots/rigging-partner-1.png, shots/rigging-partner-5.png

### F5 — On the map the panel and the controls hide the line
- **Type:** friction
- **Observed:** After closing the boxes the panel covers the lower half and the search, slider, "Found lines" and "Plan a line" most of the upper part. Anchor A was behind the panel from the start; after two taps on "−" the whole line was.
- **Expected:** To see the line and its surroundings together, to find the road and the way in.
- **Quote:** "I zoom out to see where it is and then it's gone."
- **Evidence:** shots/rigging-partner-7.png, shots/rigging-partner-8.png
