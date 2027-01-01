# Rigging partner — 01.01.2027, iPhone 15 (emulated)

## S1 — A line lands in the group chat: done
- Expected a map with a pin. → Tapped the link. → Got the line full screen: "494 m", a turning 3D view and a height profile with "62,6 m Luft". I know what I am looking at without a tap. (shots/rigging-partner-1.png)
- Expected trees and anchors further down. → Scrolled once. → "Kleinster Abstand 3,7 m", "No-Fall-Zonen 9 m", "Durch Bäume 0 %", "Höhenunterschied 0,1 m". All the questions I would have asked Erik. Last line: "Zugang, Schutzgebiete und Anker sind nicht geprüft". Fair. (shots/rigging-partner-2.png)
- Where is it, how far do I drive? Nothing in this view says. → Tapped ×. → Map, but search, layers and the green button cover the top and the numbers cover the bottom; I see a short piece of the line between them. (shots/rigging-partner-3.png)
- Tapped − three times to find a town. → The line slid behind the numbers panel. I can read "Grabkoer Heide" and "B 97", the line itself is gone. (shots/rigging-partner-4.png)
- Verdict: yes, worth going to look. Decided by the height: 62 m of air over terraces, level, no trees. The drive I still do not know.

## S3 — A wish-line, not a plan: partly
- Expected something that says "dream" or "plan". → Opened the link. → Same screen as any other line: "486 m", 3D, profile. The label for the biggest air sits on top of the brown slope at B and I cannot read it. (shots/rigging-partner-5.png)
- Wondered whether 5 % is honest at this length. → Tapped "?" next to "Falltiefe". → A "Rigg-Rechner" with webbing, pretension and weight. More than I want now, but the first paragraph answers me: 5 % is only what the search used. Closed it. (shots/rigging-partner-6.png)
- Scrolled to the numbers. → "Kleinster Abstand 3,0 m", "Max. Luft 43,1 m", "Durch Bäume 0 %". No score, no overall word. (shots/rigging-partner-7.png)
- Expected more sag to cost clearance. → Pulled "Falltiefe" to 7 %. → "Max. Luft" drops to 40,0 m, but "Kleinster Abstand" goes UP from 3,0 m to 4,7 m, and "No-Fall-Zonen" grows from 9 m to 13 m. Had to think about that. (shots/rigging-partner-8.png)
- Tapped × for the map. → Half-covered word "Steinbruch" behind the "Line planen" button, and A is under the numbers panel. (shots/rigging-partner-9.png)
- Verdict: the shape works, even with more sag. That it is a dream because it is a quarry I worked out from a covered map label, not from the numbers.

## S4 — From the link to the ground: done
- Expected a button like "Route" or "in Maps öffnen". → Scrolled the line once. → No such button, but under "Rigghöhe A" and "Rigghöhe B" there are blue coordinates, "51.878091, 14.570324". They are what I need, filed under the anchor height. (shots/rigging-partner-10.png)
- Expected a tap to open my maps app. → Tapped A's coordinates. → Nothing visible here. The link is a `geo:` address that hands over to another app, which this test setup cannot show; whether an iPhone opens it from a chat app's browser has to be tried on a real one. I can still read or copy the numbers.
- Looked at "GM ↗" at the top. → It leads to Google Maps at the middle of the map view, satellite, without a pin on A or B. Not followed.
- Tapped "teilen" to send the spot on. → No visible reaction; share sheet and clipboard do not exist in this setup, so not counted. (shots/rigging-partner-11.png)
- Verdict: I have a position for each anchor in two actions. Where to park or walk in, I look up myself.

## S5 — The one from last week: done
- Seed: searched "Rathen", took a 224 m line, "speichern", left the name empty. (shots/rigging-partner-14.png, shots/rigging-partner-15.png, shots/rigging-partner-16.png)
- Expected my line somewhere on the start page. → Opened the bare address. → "Meine" top left and "Meine Lines 1". Good. (shots/rigging-partner-17.png)
- Tapped "Meine". → "224-m-Line, 224 m · 298 km entfernt". Entfernt from what? It does not know where I am. (shots/rigging-partner-18.png)
- Expected the line with its profile. → Tapped it. → A panel about the "Spot": name field, "verschieben", a red ×, "Geheimer Spot", "Spot löschen". No profile, and the map is covered. (shots/rigging-partner-19.png)
- I want to move an anchor, so "verschieben" looks right. → Its only choice is "zum Entwurf". That is not it. Left it alone.
- Tapped the line name a second time. → Panel closes, profile and a yellow "bearbeiten" appear. (shots/rigging-partner-20.png)
- Tapped "bearbeiten". → Striped border, "fertig", "Bearbeiten beenden". Clear. But A is under the numbers panel and B is half under its edge; lucky that I wanted B. (shots/rigging-partner-21.png)
- Dragged B a little. → 236 m, profile redrawn. (shots/rigging-partner-22.png)
- Expected "gespeichert". → Tapped "fertig". → Back to the normal view, no word about saving. (shots/rigging-partner-23.png)
- Opened "Meine" to check. → It is now "236-m-Line", with "rückgängig". So it was saved, over the old one. (shots/rigging-partner-24.png)
- Tapped "Line teilen". → No visible reaction; share sheet and clipboard do not exist in this setup, so not counted. The address bar already holds the changed end. (shots/rigging-partner-25.png)
- Not checked: whether the changed line is still there after reopening the site. My last look failed on a mistyped browser command, and the session was closed by then.

## Findings
### F1 — "verschieben" does not move an anchor
- **Type:** confusion
- **Observed:** S5. "Meine" → tap the kept line: next to its name is a menu "verschieben". Its only choice is "zum Entwurf". Moving an anchor is under "bearbeiten", which this panel does not show; it appears after tapping the line name again.
- **Expected:** a tap on my kept line shows the line, with "bearbeiten" in reach. I came to move one end, and the one word that says "move" is about something else.
- **Quote:** "Ich will den Anker verschieben, da steht verschieben, und dann soll ich einen Entwurf draus machen?"
- **Evidence:** shots/rigging-partner-19.png

### F2 — On the phone the panels cover the line on the map
- **Type:** friction
- **Observed:** S1, S3, S5. After × from full screen, or after opening a kept line, search, layer list and "Line planen" cover the top and the numbers panel covers the bottom half. In S1 only a short piece of the line shows, and after three taps on − it is fully behind the panel. In S5's edit mode anchor A is under the panel and B half under its edge.
- **Expected:** the whole line in the free part of the map, and both anchors reachable when editing.
- **Quote:** "Wo ist die Line jetzt hin?"
- **Evidence:** shots/rigging-partner-3.png, shots/rigging-partner-4.png, shots/rigging-partner-21.png

### F3 — The link does not say where the line is
- **Type:** friction
- **Observed:** S1, S3. The full-screen view shows "494 m", 3D, profile and numbers, but no town or region; the only location is the coordinates under "Rigghöhe A" and "Rigghöhe B". In S1, × and three taps on − gave "Grabkoer Heide" and "B 97", no town I know.
- **Expected:** enough to guess the drive, since that is half of "worth a Saturday".
- **Quote:** "Sieht gut aus, aber wo ist das? Ich frag Erik."
- **Evidence:** shots/rigging-partner-1.png, shots/rigging-partner-4.png

### F4 — Nothing separates a wish-line from a plan
- **Type:** friction
- **Observed:** S3. The wish-line opens on the same screen as the S1 line, with similar numbers (486 m, 3,0 m "Kleinster Abstand", 0 % "Durch Bäume"). There is no score or overall word. That it lies in a quarry shows only as the map label "Steinbruch", half covered by "Line planen".
- **Expected:** the tool's own view of how plausible it is, or at least the quarry named next to the numbers.
- **Quote:** "Laut den Zahlen ist das genauso gut wie die andere. Warum ist das dann eine Wish-Line?"
- **Evidence:** shots/rigging-partner-7.png, shots/rigging-partner-9.png

### F5 — More sag makes "Kleinster Abstand" larger
- **Type:** confusion
- **Observed:** S3. "Falltiefe" from 5,0 % to 7,0 %: "Kleinster Abstand" goes from 3,0 m to 4,7 m, while "Max. Luft" falls from 43,1 m to 40,0 m and "No-Fall-Zonen" grows from 9 m to 13 m. The small print "außerhalb der No-Fall-Zonen" is the only hint at why.
- **Expected:** a deeper line gets closer to the ground. A number that improves when I make things worse costs trust.
- **Quote:** "Ich häng tiefer und hab mehr Abstand? Dann glaub ich der Zahl nicht."
- **Evidence:** shots/rigging-partner-7.png, shots/rigging-partner-8.png

### F6 — The "m Luft" label is unreadable when it sits near B
- **Type:** friction
- **Observed:** S3, S5. In the profile the blue "43,1 m Luft" is drawn over the brown slope at B, and "10,8 m Luft" over the slope and trees. In S1, with the label mid-profile, it reads fine.
- **Expected:** to read the height in the first picture; otherwise I have to scroll to "Max. Luft".
- **Quote:** "Irgendwas Meter Luft."
- **Evidence:** shots/rigging-partner-5.png, shots/rigging-partner-14.png

### F7 — "fertig" does not say that the change was saved
- **Type:** confusion
- **Observed:** S5. After dragging B and tapping "fertig" the normal view returns without a message. Only "Meine" shows it: the entry changed from "224-m-Line" to "236-m-Line". Nothing says that the old version was overwritten.
- **Expected:** a short "gespeichert".
- **Quote:** "Ist das jetzt drin oder nicht?"
- **Evidence:** shots/rigging-partner-23.png, shots/rigging-partner-24.png

### F8 — "298 km entfernt" without saying from where
- **Type:** confusion
- **Observed:** S5. The list under "Meine" shows "224 m · 298 km entfernt" although the site has no location for me. What it is measured from is not stated.
- **Expected:** the distance from me, or none.
- **Quote:** "298 Kilometer von wo?"
- **Evidence:** shots/rigging-partner-18.png

### F9 — The position is filed under the anchor height
- **Type:** friction
- **Observed:** S4. The coordinates to hand to a maps app are small print in the last two boxes, "Rigghöhe A" and "Rigghöhe B". The button that looks like the way to Google Maps, "GM ↗", points at the middle of the map view and carries no pin for A or B.
- **Expected:** one obvious "open in maps" for the spot.
- **Quote:** "Ach da unten, bei der Rigghöhe."
- **Evidence:** shots/rigging-partner-10.png

## Went well
- S1: the link opens straight on the line; length, 3D and profile are on the first screen without a tap.
- S1: one scroll gives clearance, sag, no-fall zones, trees and height difference, in words a highliner uses.
- "Zugang, Schutzgebiete und Anker sind nicht geprüft" is honest and stands right under the numbers.
- S3: the "?" at "Falltiefe" says plainly that 5 % is only the search's assumption.
- S4: both anchors have coordinates, and they are links.
- S5: the kept line is easy to find again ("Meine", top left), edit mode is unmistakable, and the profile follows the dragged anchor.
