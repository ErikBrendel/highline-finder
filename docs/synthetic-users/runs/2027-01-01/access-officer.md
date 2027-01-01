# Access officer — 01.01.2027, desktop

## S1 — Our rocks: done
- Expected a map → opened the link → an intro window. Read the yellow box: "Nicht in den Daten: wem der Boden gehört, ob er geschützt ist …". Honest, but it means the tool does not know my closures. shots/access-officer-1.png
- Expected to have to hunt for the place → typed "Battert" → found at once, including "Battertfelsen beim Schloß Hohenbaden". shots/access-officer-2.png
- Expected nothing, or a warning → chose the rocks → coloured lines directly on the rocks, "Potenzielle Lines 6 hier". No warning on the map. shots/access-officer-3.png
- Clicked the longest → "201 m", profile, and coordinates for both anchors. Last line, small and grey: "Zugang, Schutzgebiete und Anker sind nicht geprüft." shots/access-officer-4.png
- Looked in "Filter" for protected areas → only length, air, trees, offlevel. shots/access-officer-5.png
- Switched to "OSM" → a green outline around the rocks, without an explanation. shots/access-officer-6.png
- Opened "Öffentliche Lines (51)" → no Battert in the list. Good. shots/access-officer-7.png
- Answer: yes, lines are shown there; no, nothing says that this place is protected.

## S2 — This one has to go: gave up
- Expected "melden" or a contact at the open line → there is only "speichern", "bearbeiten", "Vollbild", "×". shots/access-officer-8.png
- Opened the "i" at the bottom right, hoping for an imprint → only data sources. shots/access-officer-9.png
- Pressed "teilen" → "kopiert". So I have a link, but nobody to send it to. shots/access-officer-10.png
- Opened the "i" at the top → "Feedback": "Erstell ein Issue auf GitHub … Issues sind öffentlich, also lass Spots weg, die geheim bleiben sollen." My case exactly, and it is told to stay away. The link leads to github.com/ErikBrendel/highline-finder/issues; not followed further. shots/access-officer-11.png
- Stopped: the only way is public, and nothing says whether places are removed on request.

## S3 — What do I tell the board?: partly
- Expected an "about us" → the info window (still fresh from S2) says what is claimed: potential lines are computed, "Niemand hat sie geprüft"; public lines "wurden wirklich geriggt". It also says what is not claimed: ownership, protection, anchors. Usable for the board. shots/access-officer-11.png
- Looked for who runs it → no name, club or imprint. "erikbrendel" stands only in the web address and in the GitHub link's target.
- Expected public lines to say whether they were permitted → opened "Hohnstein, August 2019": occasion, two sources, "Die Enden können rund 10 m danebenliegen". Nothing on permission or current access. shots/access-officer-12.png
- Surprise on the same screen: the base map itself is labelled "Nationalpark Kernzone" and "Nationalpark Sächsische Schweiz", and green potential lines run across it like anywhere else.
- Sentence for the board: "A calculator for terrain, not a list of permitted spots; it does not know closures. We do not recommend it to members as long as closed rocks are drawn like all others and nobody can be reached privately."

## Findings
### F1 — No private way to have a place removed
- **Type:** blocker
- **Observed:** With a line open there is no report or contact button (only "speichern", "bearbeiten", "Vollbild", "×"). The info window's only channel is "Erstell ein Issue auf GitHub", followed by "Issues sind öffentlich, also lass Spots weg, die geheim bleiben sollen." No mail address or phone number, and no word on whether places are removed on request.
- **Expected:** A mail address, and one sentence on what happens after a request. Naming the rock in public is exactly what has to be avoided.
- **Quote:** "I am supposed to keep the secret rock out of it. Then how do I tell you which one it is?"
- **Evidence:** shots/access-officer-11.png

### F2 — Lines on the Battert rocks, with nothing saying that this place is protected
- **Type:** blocker
- **Observed:** Search "Battert" → "Battertfelsen beim Schloß Hohenbaden": several coloured potential lines lie on the rocks ("6 hier" in the view). The opened 201 m line gives exact coordinates for both anchors. The only hint is the general last line "Zugang, Schutzgebiete und Anker sind nicht geprüft.", the same small grey text below all the figures. No mention of a reserve or a falcon closure.
- **Expected:** A note at this line that it lies in a nature reserve and that closures must be asked about locally, or no line there.
- **Quote:** "A stranger sees a green line and two coordinates. That it is a falcon rock, they learn from the authority."
- **Evidence:** shots/access-officer-3.png, shots/access-officer-4.png

### F3 — Potential lines cross an area the map itself labels "Nationalpark Kernzone"
- **Type:** friction
- **Observed:** "Öffentliche Lines" → "Hohnstein, August 2019", background "OSM": the map prints "Nationalpark Kernzone" and "Nationalpark Sächsische Schweiz"; many green potential lines are drawn there in the usual style. At the Battert the same background shows only a green outline without a name or legend.
- **Expected:** If the background knows the boundary, the line should mention it.
- **Quote:** "It says core zone right there on the map, and you draw green lines through it."
- **Evidence:** shots/access-officer-12.png, shots/access-officer-6.png

### F4 — Nobody is named as responsible
- **Type:** friction
- **Observed:** The info window has "Daten", "Datenschutz" and "Feedback", but no name, club or imprint. "dieses Projekts" is the only self-description. The name can only be guessed from the web address or the GitHub link.
- **Expected:** One line saying who makes this and why; the board asks that first.
- **Quote:** "Who is 'this project'? I cannot tell the board 'somebody on the internet'."
- **Evidence:** shots/access-officer-11.png

### F5 — A public line does not say whether it was permitted or may be repeated
- **Type:** confusion
- **Observed:** "Hohnstein, August 2019" names the event, two sources and the placement error, but nothing on permission then or access today. This view also shows no "nicht geprüft" note, unlike a potential line. Only this one public spot was opened.
- **Expected:** A sentence that a line rigged once for an event is not open to everybody.
- **Quote:** "Rigged once for an event, with or without a permit? Our members will read it as 'allowed'."
- **Evidence:** shots/access-officer-12.png

### F6 — Protected areas cannot be shown or filtered
- **Type:** wish
- **Observed:** "Filter" offers "Falltiefe", "Min. Score", "Länge", "Min. Luft unter der Line", "Max. Anteil in Bäumen, geschätzt" and "Max. Offlevel". Nothing for protected areas.
- **Expected:** A layer or filter for reserves, as in the official map portals used at work; it would have answered S1 at once.
- **Quote:** "Every state map portal has a nature reserve layer. That is the first thing I switch on."
- **Evidence:** shots/access-officer-5.png

## Went well
- "Battert" was found by name at the first try, with the rocks as a separate result.
- The yellow box "Nicht in den Daten: wem der Boden gehört, ob er geschützt ist …" is honest, and visible without scrolling on the first visit.
- "Potenzielle Lines … Niemand hat sie geprüft" and "Öffentliche Lines wurden wirklich geriggt" are clearly told apart; the Battert is not in the public list.
- The public spot opened names its sources and how far off its ends can be.
