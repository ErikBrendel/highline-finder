# Newcomer — 01.01.2027, Pixel 7

## S1 — What am I looking at?: done
- Expected a map with a pin → tapped the link → a full-screen line: 3D view of a big open pit with a red line from A to B, a side profile below it, "494 m" as the title. Understood without reading. shots/newcomer-1.png
- Wanted to know where this is → no place name anywhere on the screen, only coordinates at the bottom.
- "Falltiefe" is the only tile with a word I was unsure of → tapped "?" → expected one sentence, got the "Rigg-Rechner": two dense paragraphs, a webbing menu, four sliders, a results table, then a webbing price-list-like table. The first sentence does answer it. Closed it. shots/newcomer-2.png, shots/newcomer-3.png
- My sentence: "Somebody proposes a 494 m line across an open pit, about 63 m up at the highest, sagging about 25 m in the middle."

## S2 — What the tool does not know: done
- Scrolled down past all tiles → last line, small grey text: "Aus Höhendaten, die Jahre alt sein können. Zugang, Schutzgebiete und Anker sind nicht geprüft." It is not on the first screen. shots/newcomer-4.png
- Still wondered about the owner → tapped "i" → first screen is about discovering, planning, sharing. shots/newcomer-5.png
- Further down, under "Daten": "Nicht in den Daten: wem der Boden gehört, ob er geschützt ist, ob ein Baum oder Fels hält. Zugang, Erlaubnis und die Entscheidung zu riggen liegen bei dir." That answers all of it.

## S3 — Is there something near me?: done
- Played someone living in Potsdam (my choice, the persona names no town).
- Expected "×" to get me to the map → the line shrank to a panel over the lower half, still scrolled down, so its "×" was out of sight. shots/newcomer-6.png
- Typed "Potsdam" in "Ort oder Koordinaten suchen" → right town on top of the list. shots/newcomer-7.png
- Tapped it → the map moved, but the old 494 m panel stayed and covered Potsdam itself. shots/newcomer-8.png
- Scrolled the panel up, found "×", closed it → Potsdam in the middle, one blue dot near Berlin. shots/newcomer-9.png, shots/newcomer-10.png
- Tapped the dot → "Berlin, Teufelsberg", four lines of 20–25 m, about 15 m high, with the story and links. What I wanted. shots/newcomer-11.png
- Switched on "Potenzielle Lines", zoomed out → "14 hier", thin lines in green, yellow and orange. Looked for what the colours mean: not on the map, not under "Filter", not seen in "i". shots/newcomer-12.png, shots/newcomer-14.png
- Tapped one → 330 m, with an orange "!" on "Durch Bäume 12 %". Clear that this one has a problem. shots/newcomer-13.png

## S4 — The festival everybody talks about: done
- Expected a map → got the "Highline Finder" welcome text over it. Read the two bold lines: "Potenzielle Lines" are computed, "Öffentliche Lines" were really rigged. Closed it. shots/newcomer-15.png
- Germany covered in red and beige, "~890.000 hier". Meant nothing to me, went straight to the search. shots/newcomer-16.png
- Typed "Meisterstein" → first result "Meisterstein, Winterberg". All results are places on the map, none says "21 Lines". shots/newcomer-17.png
- Tapped it → blue circle with thick blue lines, thin green ones between and next to them. Blue matches the blue eye of "Öffentliche Lines", so these are the real ones. shots/newcomer-18.png
- Tapped the blue circle, expecting its list → nothing. Tapped another spot in it → nothing. shots/newcomer-19.png, shots/newcomer-20.png
- Third try, "☰ Öffentliche" → list of spots → "Meisterstein, 21 Lines" → description, festival link, all lines with names. Scrolled to the end: "Wall – H12", 197 m, is the longest. shots/newcomer-21.png, shots/newcomer-22.png
- "Vollbild" → the whole quarry in 3D with the lake and all lines. This is the picture I came for. shots/newcomer-23.png
- Back in the list, tapped H12 → 52,4 m of air, sag 9,9 m. The highest of the 21 I could only find by opening each one. shots/newcomer-25.png
- Test setup: the browser stalled on the H12 tap the first time, and again when merely reopening the page. Repeated from a fresh start without trouble; not counted against the product.

## Findings
### F1 — Tapping the blue Meisterstein circle does nothing
- **Type:** friction
- **Observed:** Bare link, search "Meisterstein", tap the first result. The spot is a large blue circle with lines in it. Two taps on empty parts of the circle (between and below the lines) had no effect. In S3 a tap on the small blue dot at Berlin opened the spot's list. Only "☰ Öffentliche" → "Meisterstein" led to the list here. Tapping directly on a blue line was not tried.
- **Expected:** The same as with the small dot: the circle opens the spot with its description and lines.
- **Quote:** "I'm tapping right on it. Is it loading, or is this just decoration?"
- **Evidence:** shots/newcomer-18.png, shots/newcomer-19.png, shots/newcomer-20.png, compare shots/newcomer-11.png

### F2 — The old line's panel stays over the place I searched for
- **Type:** friction
- **Observed:** Shared 494 m line, "×" in full screen, search "Potsdam", tap the result. The map moves about 120 km away, but the 494 m panel stays open over the lower half and covers Potsdam itself. Because it had been scrolled down, its top row with "×" was out of sight and had to be scrolled back first.
- **Expected:** To see the town I searched for; at least the "×" always in view.
- **Quote:** "I asked for Potsdam and I'm still looking at the pit."
- **Evidence:** shots/newcomer-6.png, shots/newcomer-8.png, shots/newcomer-9.png

### F3 — The colours of the potential lines are not explained
- **Type:** confusion
- **Observed:** With "Potenzielle Lines" on, lines are drawn in green, yellow and orange, while the switch's eye is red and the overview is red and beige. No legend on the map, in the open "Filter" panel or in the "i" text. "Filter" has "Min. Score" without saying what the score is or that it has to do with the colour.
- **Expected:** One line saying what green means. Without it, green reads as "good to go", on lines that "i" says nobody has checked.
- **Quote:** "Green is the safe ones, right?"
- **Evidence:** shots/newcomer-12.png, shots/newcomer-14.png, shots/newcomer-16.png, shots/newcomer-18.png

### F4 — What is not checked is the last, smallest text, and ownership is only in "i"
- **Type:** friction
- **Observed:** On the shared line, "Zugang, Schutzgebiete und Anker sind nicht geprüft." is small grey text below all tiles, off the first screen. It does not mention the owner. "wem der Boden gehört … ob ein Baum oder Fels hält" stands only in "i" under "Daten", below the fold there too. Somebody arriving by a line link does not get the "i" text shown, unlike with the bare link.
- **Expected:** To meet this without looking for it. I found it because I was asking; somebody who only looks at the picture and "Durch Bäume 0 %" in green does not.
- **Quote:** "So nobody has checked the anchors? That should not be the last thing I read."
- **Evidence:** shots/newcomer-1.png, shots/newcomer-4.png, shots/newcomer-5.png

### F5 — "?" next to "Falltiefe" opens a calculator instead of an explanation
- **Type:** confusion
- **Observed:** Tapping "?" opens the "Rigg-Rechner": two paragraphs with kN values, a webbing menu, four sliders, three results, then a table of webbings. The explanation is the first sentence. The results include "Backup-Fall 70,8 m" while the line has 62,6 m of air at its highest; the dialog does not comment on that.
- **Expected:** One or two sentences on what the word means, with the calculator behind a further tap.
- **Quote:** "I wanted to know what the word means, not rig the thing."
- **Evidence:** shots/newcomer-2.png, shots/newcomer-3.png

### F6 — The spot's list shows lengths but no heights
- **Type:** wish
- **Observed:** Meisterstein's list gives name and length for 21 lines, sorted shortest first, so the longest is at the very bottom. The height ("Max. Luft") shows only after opening a line.
- **Expected:** Length and height side by side, since "how big" is both.
- **Quote:** "197 m, okay, but which one is the high one they keep talking about?"
- **Evidence:** shots/newcomer-22.png, shots/newcomer-25.png

### F7 — An opened festival line loses its name
- **Type:** confusion
- **Observed:** Tap "Wall – H12" in the list: the panel's title is only "197 m". "Wall – H12" is nowhere on that screen. In the same profile "4,2 m" and "52,4 m Luft" are printed over the terrain and hard to read.
- **Expected:** The name as the title, because that is what the others say in the chat.
- **Quote:** "Did I open H12 or the one next to it?"
- **Evidence:** shots/newcomer-25.png

## Went well
- The shared link explains itself: 3D view, profile and "494 m" on the first screen, no welcome text in the way.
- The full-screen line does not pull you into browsing; the map comes only after "×".
- Search finds "Potsdam" and "Meisterstein" as the first result.
- Blue, thick public lines are easy to tell from the thin computed ones, and the welcome text says which is which.
- The spot pages (Teufelsberg, Meisterstein) say what the place is, how exact the lines are, and link to the sources.
- Meisterstein in "Vollbild" shows the place better than a description could.
- The orange "!" on a tile makes a problem visible without knowing the numbers.
