# Newcomer — 2026-12-30, Pixel 7

## S1 — What am I looking at?: done, but close to putting the phone down
- Tapped the link expecting a map or a picture of the line. Got a screen full of text instead, with the picture
  greyed out behind it ([newcomer-1](shots/newcomer-1.png)). Read the first two sentences ("One span, measured
  against the public survey of the ground it crosses") and the yellow box, skipped the bullets, tapped "close".
- Then it clicked at once: a 3D slope with a red line from A to B, below it a cross-section with "494 m" and
  "72.3 m air" ([newcomer-2](shots/newcomer-2.png)). This is the screen the link should have opened on. In one
  sentence: "Somebody proposes a line of almost 500 m across a huge pit, about 70 m up." Done.
- Could not say where it is. No place name in the full view.
- "3.0 % of span" meant nothing, so tapped "?" next to "Fall depth". Got a "Rig calculator" with kN, webbing and
  backup slack ([newcomer-3](shots/newcomer-3.png)). Its first sentence did answer the question; ignored the rest.
- Wanted the map to see where it is. Tapped "close" on the full view: a second wall of text came up, cut off at the
  right edge, with no close button in sight ([newcomer-9](shots/newcomer-9.png)). Slid it sideways and found "close"
  ([newcomer-6](shots/newcomer-6.png)). A less patient person leaves here.
- On the map, zoomed out three times. The line slid under the panel, which covers the lower half
  ([newcomer-12](shots/newcomer-12.png)). Read "Grabko" and "B 97" and guessed the Lausitz.

## S2 — What the tool does not know: done
- Went back to "full view" and scrolled. The blue box "Computed, not checked" sits between the picture and the
  numbers, and says rigging, access and protection "are yours to find out" ([newcomer-13](shots/newcomer-13.png)).
  Hard to miss.
- The yellow box "What it cannot tell you" names ownership, protection, changed ground, tree and access. It was on
  the very first screen, and the "i" button brings it back from the full view ([newcomer-14](shots/newcomer-14.png)).
  From the map, "i" opens a different text whose first screen has the shorter "Computed, not checked" version
  ([newcomer-15](shots/newcomer-15.png)).
- No green score anywhere. "Clears every hard limit this tool checks." is small and grey, and did not read as "go".
- "Anchors: ground to ground" left a question open: what would the line be fixed to?

## Findings

### F1 — Leaving the full view opens a second help text that is cut off, with its close button off screen
- **Type:** blocker
- **Observed:** Opened the link, closed the first text, tapped "close" in the full view. A second "Highline Finder"
  dialog opened by itself, wider than the screen: sentences end mid-word at the right edge and "close" is not
  visible. Tapped through twice, same result; leaving with Escape gave it too. Sliding the page sideways reveals
  "close", and it works. The same text opened later with "i" fits the screen. Seen in an emulated phone, so worth
  one check on a real one.
- **Expected:** The map, since the first text said "Close the full view and the map is underneath it."
- **Quote:** "I just closed one of these. Now there's another one and I can't even get rid of it."
- **Evidence:** shots/newcomer-9.png, shots/newcomer-6.png, shots/newcomer-15.png

### F2 — The shared link opens on text, not on the line
- **Type:** friction
- **Observed:** The first screen is a full-height dialog with three headed bullet lists, a yellow box, "Import them"
  and "136 map tiles kept on this device, 10 MB." The line is greyed out behind it.
- **Expected:** The line the others are talking about, straight away.
- **Quote:** "They sent me a line and I got the manual."
- **Evidence:** shots/newcomer-1.png, compare shots/newcomer-2.png

### F3 — Nothing says where the line is
- **Type:** confusion
- **Observed:** The full view's title is "494 m". The only location is two coordinate pairs at the very bottom. On
  the map, zooming out for context moves the line behind the panel.
- **Expected:** A place or nearest village next to the length.
- **Quote:** "Half a kilometre, okay, but where? I'd have to ask, and that's what I wanted to avoid."
- **Evidence:** shots/newcomer-2.png, shots/newcomer-12.png, shots/newcomer-13.png

### F4 — "Anchors: ground to ground" does not say that the anchor itself is unanswered
- **Type:** confusion
- **Observed:** The numbers list "Anchors — ground to ground". The yellow box mentions "whether the tree is sound",
  but no tree is offered as an anchor here. Neither place says that what to fix the line to is still open.
- **Expected:** Either what the anchor is, or a plain "not known".
- **Quote:** "Ground to ground, so do you just put something in the ground? Is that normal?"
- **Evidence:** shots/newcomer-13.png, shots/newcomer-14.png

### F5 — The "?" at "Fall depth" answers with a rig calculator
- **Type:** friction
- **Observed:** Tapping "?" opens "Rig calculator": two paragraphs, then webbing, pretension in kN, walker, span,
  backup slack. The explanation is the first sentence.
- **Expected:** One or two sentences on what "3.0 % of span" means.
- **Quote:** "I wanted to know what the word means, not set the pretension."
- **Evidence:** shots/newcomer-3.png
