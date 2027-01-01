# Urban rigger — 01.01.2027, desktop

## S1 — Does it do cities?: partly
Expected a forest tool → read the intro: "Auch Bäume und Dächer sind gemessen, außer in Thüringen und Schleswig-Holstein" → roofs are in there, and "Line planen" works anywhere (shots/urban-rigger-1.png). Expected the filter to offer buildings → it only says "Aus Höhendaten berechnet, nicht vor Ort geprüft" (shots/urban-rigger-2.png). Searched "Nonnenstraße Leipzig" → found at once, "Potenzielle Lines 0 hier", no reason given (shots/urban-rigger-4.png). I understand I can plan by hand; that the computed lines leave buildings out I only guess.

## S2 — My own city: done
Pressed Ortho, zoomed in, "Line planen", clicked the loft roof and the roof across the river → 73 m, both ends "auf einem Dach" (shots/urban-rigger-6.png). Did not expect that in Leipzig. But this first line ran along a structure across the river and the numbers did not fit the picture (F2). Fullscreen shows the blocks in 3D (shots/urban-rigger-7.png). Dragged both anchors to the next pair of roofs → 67 m, 28,0 m over the water, level ends (shots/urban-rigger-8.png). That is the number I never had.

## S3 — What the roof end actually is: partly
Expected a number → got a 3D block with the line hanging off two roof corners, "auf einem Dach auf 86,1 m" (shots/urban-rigger-9.png). 49 m high or 86? Had to work out that 86,1 m is sea level. Zoomed in: roof edges and bumps are visible, raw cells too; hovering the profile at the anchor says "0,0 m über Boden, Boden auf 86,1 m" (shots/urban-rigger-10.png, shots/urban-rigger-11.png). Closed fullscreen to see which building → whole of Germany (shots/urban-rigger-12.png). Typed the coordinates into the search → an industrial block on Angermünder Straße, "Industriegebiet am Binnenhafen", no building name (shots/urban-rigger-13.png, shots/urban-rigger-14.png). I can say what it stands on, and the intro says roofs are measured; this page itself does not say measured, nor from when.

## S4 — What has been done in Berlin: done
Expected to hunt on the map → "Öffentliche Lines (51)" lists three Berlin spots by name (shots/urban-rigger-15.png). Westhafen: tower of the Hauptgebäude to tower of the Getreidespeicher, 303 m, about 40 m, two dates, links to the club's posts (shots/urban-rigger-16.png, shots/urban-rigger-17.png). Jahn-Sportpark: between floodlight masts, with the honest note that two are blown up (shots/urban-rigger-18-Jahn-Sportpark.png). Surprise: Leipzig-Grünau, June 2026, three lines between housing blocks, together with the WOGETRA (shots/urban-rigger-18-Grünau.png). That is my argument for the LWB. How it was slung to the buildings is only hinted at ("A-Frames").

## S5 — Something to put in front of an owner: partly
Reopened my 67 m line by its link. Expected an export or PDF button → there is only "teilen", which flips to "kopiert" for a moment (shots/urban-rigger-19.png). Saved it as "Lofts Nonnenstraße über die Weiße Elster" (shots/urban-rigger-20.png); the list then says 66 m, the panel 67 m (shots/urban-rigger-21.png). Opened the shared link fresh, as the owner would: name, length, photo, profile are there, next to "speichern", "bearbeiten", "Line planen" and a wall of rigger words (shots/urban-rigger-22.png). Vollbild is the better picture (shots/urban-rigger-23.png). Printed it: one page, but with all buttons, no map, and the last row of cards cut through (shots/urban-rigger-print.pdf). Better than my screenshot, but I would still build the page for the housing company myself.

## Findings
### F1 — No page for an owner: printing cuts off and leaves out the map
- **Type:** blocker
- **Observed:** With a line open, the only way out is "teilen" (a link). Printing from "Vollbild" gives one page with the buttons ("speichern", "bearbeiten", "teilen", the "Falltiefe" slider), no map or aerial photo, and the last card row cut: "Rigghöhe A/B" lose their text and coordinates, and the "Aus Höhendaten …" note is missing. Printing from the map view squeezes the panel into a narrow column, and the line is not visible on the map.
- **Expected:** One clean page: where (map), how long, how high, over what. That is the attachment for the email to the LWB.
- **Quote:** "Das kann ich der LWB so nicht schicken, da sind ja noch die Knöpfe drauf. Und wo das ist, steht auch nicht drauf."
- **Evidence:** shots/urban-rigger-print.pdf, shots/urban-rigger-23.png

### F2 — The smallest clearance is given at a different place than the chart marks
- **Type:** confusion
- **Observed:** First line in Leipzig (A 51.327394, 12.341732, B 51.327045, 12.342612). The card "Kleinster Abstand" says "-0,9 m bei 31 m, die Suche verlangt 1 m über Wasser"; the chart puts its "-0,9 m" label over the roof near B, at about 61 m. The "26,3 m Luft" marker stands inside a solid block that reaches up to the line, at about 23 m.
- **Expected:** Card and chart name the same place, and the air is not measured through something solid.
- **Quote:** "Minus 0,9 über Wasser? Im Bild ist da ein Dach. Und 26 Meter Luft mitten durch einen Klotz?"
- **Evidence:** shots/urban-rigger-7.png

### F3 — The height of the building is never stated
- **Type:** confusion
- **Observed:** The roof ends read "Rigghöhe A 0,0 m, auf einem Dach auf 86,1 m". Nothing says 86,1 m is above sea level; the roof is about 49 m above the street. Hovering the chart at the anchor says "0,0 m über Boden, Boden auf 86,1 m". In Leipzig the same card says 136,9 m.
- **Expected:** "Dach, 49 m über der Straße", the number an owner knows.
- **Quote:** "86 Meter? So hoch ist das Haus nie. Und null Meter über Boden, auf dem Dach?"
- **Evidence:** shots/urban-rigger-9.png, shots/urban-rigger-11.png

### F4 — The line page does not say whether the roof height is measured, or when
- **Type:** confusion
- **Observed:** The line page says only "Aus Höhendaten, die Jahre alt sein können". That roofs are measured is written only in the "i" window ("Auch Bäume und Dächer sind gemessen, außer in Thüringen und Schleswig-Holstein"). No year anywhere I looked. The 3D view shows roof edges and bumps, without saying what they are.
- **Expected:** At the anchor: measured or estimated, and from which year.
- **Quote:** "Ist das gemessen oder geraten? Das ist für mich die ganze Frage."
- **Evidence:** shots/urban-rigger-10.png

### F5 — The same line has two lengths
- **Type:** friction
- **Observed:** After saving, the list and the suggested name say "66-m-Line / 66 m", the panel next to it "67 m". Westhafen: list "303 m", panel "304 m".
- **Expected:** One length per line.
- **Quote:** "66 oder 67? Wenn der Eigentümer das sieht, glaubt er mir den Rest auch nicht."
- **Evidence:** shots/urban-rigger-21.png, shots/urban-rigger-17.png

### F6 — Nothing says that the computed lines leave out buildings
- **Type:** confusion
- **Observed:** In the city the panel says "Potenzielle Lines 0 hier". Neither the intro ("aus Höhendaten für ganz Deutschland berechnet") nor the opened filter says that roofs are not searched, or that a roof line is planned by hand.
- **Expected:** One sentence: computed lines are terrain only, plan roofs yourself.
- **Quote:** "Null hier. Gibt es in Leipzig nichts, oder sucht das Ding keine Häuser?"
- **Evidence:** shots/urban-rigger-4.png, shots/urban-rigger-2.png

### F7 — Closing the full screen of the linked line shows all of Germany
- **Type:** friction
- **Observed:** Opened the S3 link (it carries the two ends but no map section), pressed "×" in the full screen: the map shows all of Germany with a tiny "B" near Berlin. Typing the anchor's coordinates into the search got me there. Links copied from a planned line do carry the map section.
- **Expected:** The map is at the line.
- **Quote:** "Ich will wissen, welches Haus das ist, nicht wo Deutschland liegt."
- **Evidence:** shots/urban-rigger-12.png

## Went well
- The street search found Nonnenstraße at once, and two clicks gave a length and heights on real roofs, in Leipzig.
- Dragging the anchors recalculated everything; 67 m and 28 m over the water is the number I never had.
- The 3D view shows the actual blocks with the line between them.
- The public city lines name both ends, dates, height and sources, and say how exactly they were placed.
- Leipzig-Grünau with the WOGETRA is a precedent I can quote to a housing company.
- The shared link carries the name I gave the line.
