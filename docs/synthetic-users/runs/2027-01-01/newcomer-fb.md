# Newcomer — 01.01.2027, Pixel 7 (emulated)

## S5 — Posted in the Facebook group: done
- Expected a map with pins. Got a text window first (shots/newcomer-fb-1.png). Its first lines answer my main question: "Potenzielle Lines" are calculated, "Niemand hat sie geprüft"; "Öffentliche Lines" were really rigged.
- Closed it, typed "Kassel" → a list, first entry "Kassel, Hessen" is mine (shots/newcomer-fb-2.png). Tapped it → map around Kassel with red patches, "~1.700 hier" (shots/newcomer-fb-3.png).
- Expected a tap on a red patch to open something → nothing happened, no hint (shots/newcomer-fb-4.png). Remembered "Zoom hinein" from the intro.
- Zoomed in → first still only patches (shots/newcomer-fb-5.png), then coloured lines (shots/newcomer-fb-6.png).
- Tapped one → 490 m, "Durch Bäume 61 %" with a red "!" (shots/newcomer-fb-7.png). Not that one. Closed it, zoomed to the dense group (shots/newcomer-fb-8.png), tapped another → 370 m, "Durch Bäume 0 %" (shots/newcomer-fb-9.png). That is my line.
- Pressed "teilen" → saw no reaction (shots/newcomer-fb-10.png). Pressed again → the button said "kopiert" for a moment (shots/newcomer-fb-11.png).
- In one sentence: "A map of lines a computer worked out from height data, nobody checked them, plus 51 that were really rigged."

## S6 — Saved it, where is it?: partly
- Seed, in the first browser: pressed "speichern" on the 370 m line, typed "Steinbruch Kassel", "Speichern" (shots/newcomer-fb-12.png). "Meine" and "Meine Lines 1" appeared (shots/newcomer-fb-13.png). Neither the form nor the screen afterwards said where it is stored. Closed that browser, opened a fresh one.
- Expected my line, or at least the "Meine" button → the intro window again, as if I had never been here (shots/newcomer-fb-14.png). Closed it: only "Öffentliche" in the bar, no "Meine" (shots/newcomer-fb-15.png).
- Opened "Öffentliche", the only list there is → twelve spots, mine is not among them (shots/newcomer-fb-16.png).
- Pressed "i" as the last try → under "Speichern und teilen": "Speichere deine Lines in diesem Browser" and "Lines aus einem anderen Browser exportiert?" (shots/newcomer-fb-17.png). So probably it is in the other browser. I have to work out myself that Facebook's window counts as one. I did not get the line back; I would scroll to my comment.

## Findings
### F1 — Saving does not say that the line stays in this browser only
- **Type:** friction
- **Observed:** Tap a line → "speichern" → name → "Speichern". The form "Line speichern" shows the name, "Geheimer Spot" and two buttons; afterwards "Meine Lines 1" appears. Neither mentions the browser. In a fresh browser the line is gone.
- **Expected:** a word at the moment of saving, because "gespeichert" means "still there in two days" to me.
- **Quote:** "I saved it. It said 'Meine'. Nobody told me that means only inside Facebook."
- **Evidence:** shots/newcomer-fb-12.png, shots/newcomer-fb-13.png

### F2 — In the fresh browser nothing on the map explains the missing line
- **Type:** confusion
- **Observed:** With nothing saved, the "Meine" button and the "Meine Lines" row are absent, and only "Öffentliche" is left. The only explanation is half a sentence in the intro / "i" window: "Speichere deine Lines in diesem Browser". It does not mention that an app's built-in browser is a separate one.
- **Expected:** a place called "Meine" that says it is empty here and why.
- **Quote:** "There was a button 'Meine' two days ago. Did they delete it?"
- **Evidence:** shots/newcomer-fb-15.png, shots/newcomer-fb-17.png

### F3 — The red patches look tappable but do nothing
- **Type:** friction
- **Observed:** After searching "Kassel" the map shows red patches and "~1.700 hier". A tap on a patch west of the city has no effect and gives no hint. Single lines only appear several zoom steps further in.
- **Expected:** that a tap zooms in or says "zoom in".
- **Quote:** "1,700 here, and I can't tap a single one?"
- **Evidence:** shots/newcomer-fb-3.png, shots/newcomer-fb-4.png, shots/newcomer-fb-6.png

### F4 — "teilen" confirms too briefly
- **Type:** friction
- **Observed:** The only confirmation is the button's own text changing from "teilen" to "kopiert" and back shortly after. The first time it was already back (or never changed) when the screenshot was taken, a second or more after the press; the second time it was caught. The test tool's delay makes this look worse than it is for a person watching the button. No share sheet in this setup.
- **Expected:** a message that stays long enough to read, saying the link to this line is copied.
- **Quote:** "Did that do anything? I'll press it again."
- **Evidence:** shots/newcomer-fb-10.png, shots/newcomer-fb-11.png

### F5 — "km entfernt" in the public list does not say from where
- **Type:** confusion
- **Observed:** Without a location being available, the list "Öffentliche Lines" shows "229 km entfernt", "116 km entfernt" and so on, with the whole country on the map.
- **Expected:** distance from me, since that is how I read "entfernt".
- **Quote:** "116 km from what? I never told it where I am."
- **Evidence:** shots/newcomer-fb-16.png

## Went well
- The intro's first two sentences settle "are these real spots?": "Niemand hat sie geprüft, und viele lassen sich nicht riggen" against "wurden wirklich geriggt".
- Searching "Kassel" put the right city first and jumped there.
- "Durch Bäume 61 %" with the red "!" against "0 % – die Line bleibt darüber" let me choose between two lines without asking anyone.
- The line's panel repeats the limit: "Zugang, Schutzgebiete und Anker sind nicht geprüft."
- The address of the page already points to the one line that is open.

## Test limits
- S6 used a fresh browser with the same config file as S5, as instructed; whether that config identifies itself as Facebook's browser was not checked.
- The copied link was not opened again. The zooming stood in for a pinch and took several wheel steps.
