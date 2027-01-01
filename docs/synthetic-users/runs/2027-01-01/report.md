# Synthetic user test — 01.01.2027

Personas: access officer of a climbing section (new), visiting highliner from Poland (new, Pixel 7), newcomer (Pixel 7, twice: shared
line and Facebook group), first-highline longliner, rigging partner, DSV highliner and urban rigger (both desktop). Stories run: 29,
done 19, partly 8, gave up 2. Tested on the deployed site, commit `15b4183`.
Synthetic users find observable friction; they do not show whether real people want or would pay for something.

Findings marked "checked" were reproduced with a script on the live site or confirmed in the code. The rest is what testers saw.

## Findings

### 1. No private way to ask for a place to be removed — blocker, UI, hit by access officer
The only channel is a public GitHub issue, and the text beside it asks people to keep secret spots out of it. Nobody is named as
responsible.
> "I am supposed to keep the secret rock out of it. Then how do I tell you which one it is?"

### 2. Protected rocks look like any others — blocker, data, hit by access officer and visiting highliner
Checked: potential lines stand on the Battert rocks with exact coordinates. The general note "not checked" is there and is read as
honest, but names nobody to ask and says nothing about this place. Both gave up their permission story here.

### 3. A line that fails to save looks saved — blocker, UI, found by the code check
Checked: with the browser's storage refusing, "My lines (1)" lists the spot, and after a reload it is gone. No message. The save
form also never says that a line stays in this browser only (newcomer from Facebook).

### 4. On phones, the panel covers the line it describes — friction, UI, hit by first-highline, rigging partner, visiting highliner, newcomer
Checked. The map does not move when a line is tapped, and the shared link opens the same way. Three of three taps in the lower half.
In edit mode the anchors are hidden too. Was finding 11 of the last run.

### 5. "optimieren" can leave a line buried in the hill, unmarked — friction, UI, hit by DSV highliner
Checked: an 84 m draft with 41 m height difference near 48.4951, 9.3486 becomes a level line of about 112 m, of which 108 m are no-fall
zone. That tile never gets a warning mark (`facts.ts`), so the only red one is trees.
> "It levelled my anchors by drilling through the mountain. And that's the optimised one?"

### 6. The tree filter promises less than the line shows — friction, data, hit by DSV highliner and visiting highliner
Filter at most 4 %: lines opened at 18, 6, 15 and 4 %. Filter at most 7 %: two opened at 87 and 41 %. Same cause as finding 4 of the
last run: estimated trees in the search, measured ones in the panel.

### 7. Thousands of lines, and no hint which to open — friction, UI, hit by visiting highliner, DSV highliner, first-highline, newcomer
"~31,000 here" around Garmisch, 2,700 after three filters. The colours and "Min. Score" are explained nowhere.

### 8. No walk-in — blocker for a trip, data, hit by visiting highliner
Distance to a road or path is neither on a line nor in the filters; it was guessed from the scale bar.

### 9. Without our proxy, or abroad, the app speaks in raw errors — friction, UI, found by the code check
Checked: "Potenzielle Lines: TypeError: Failed to fetch" with the proxy down; an English stack trace without WebGL.

### 10. A line just across the border looks exactly measured — confusion, data, found by the code check
Checked at Ostrov: figures without any note, from Czech 5 m terrain enlarged to 1 m.

### 11. A link without a map section closes onto all of Germany — friction, UI, hit by urban rigger
Checked in the code: only a shared spot is zoomed to, not a shared line.

### 12. Nothing to hand to a building owner — friction, UI, hit by urban rigger
Printing the full view includes the buttons, has no map, cuts the last figures and drops the note about old data.

### 13. The chart's clearance marker can stand where the figure is not — confusion, UI, hit by urban rigger
Checked on the screenshot: the tile says "-0,9 m at 31 m, over water", the chart writes "-0,9 m" over a roof at about 61 m.

### 14. Smaller ones
- "116 km entfernt" does not say from where; it is the middle of the map (checked). Newcomer, rigging partner.
- "kopiert" is easy to miss. First-highline, newcomer.
- Tapping the large Meisterstein circle does nothing, tapping the small one further out opens the spot. By design: once the
  circle fades, only its lines react (`MapView.tsx`). But it is still drawn. Newcomer.
- One line, two lengths: "66 m" in the list, "67 m" in the panel; "303 m" and "304 m" at Westhafen. Urban rigger.
- "Über einem Weg 35,3 m" reads as a height, "Über Wasser 5 m" is a length. DSV highliner.
- "auf einem Dach auf 86,1 m" does not say that this is above sea level. Urban rigger.
- "Potenzielle Lines 0 hier" in a city, without saying that roofs are not searched. Urban rigger.
- A public line does not say whether it may be repeated; Hohnstein lies in a national park's core zone. Access officer.
- "Google Maps ↗" opens the middle of the map without a pin. Rigging partner.
- "fertig" gives no sign that the change was kept. Rigging partner.

## Dropped
- **Browser hangs of minutes**, reported by several testers. 18 reloads of three views gave no block over 0.7 s and no error, and one
  tester's plain `sleep` stalled too. Most likely the computer, under the load of all the browsers.
- **"Kleinster Abstand" rises when the fall depth does.** On the shared line it falls, as expected (3.7 m at 5 %, 3.3 m at 7 %). It
  can rise where the no-fall zone grows, which is correct. The tester's own draft was not measured again.
- **Nothing tells a wish-line from a plan, no place name on a link, no guided tour:** decided against earlier.

## Went well
- A shared line opens on the line, without a text in front. Four of five testers stumbled over that last time.
- All who read the intro could tell potential from public lines, and called the "not checked" note honest.
- The place search was everybody's first move and worked every time.
- The public lines are the strongest argument for the sceptic: Hockstein measures 358 m against 360 m in the reports.
- The urban rigger got a length and a height between two Leipzig roofs in two clicks: "the number I never had".

## Status quo wins
- Permission itself: the tool can name whom to ask, not answer.
- Whether a tree or rock holds, and whether a closed rock may be used this month.

## Not tested
- Real phones: pinch, a thumb instead of a pointer, saved lines inside Facebook's own browser. The iPhone was Chrome in its size.
- Secret spots and their password, export and import.
- A sceptic's own line with a surveyed length.
