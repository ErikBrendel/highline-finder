# Urban rigger — 2026-12-30, desktop 1440x900
## S1 — Does it do cities?: done
- Expected a forest tool. The opening dialog says under "Found lines": "Both ends are on the ground. Lines from a roof you have to plan yourself." Answered on the first screen, without a click (shots/urban-rigger-1.png).
- Scrolled down, clicked Sachsen on the small Germany map: "Buildings: the state's 3D model, roofs measured" (shots/urban-rigger-2.png). My state is covered. Worked well.
## S2 — My own city: done
- Typed "Nonnenstraße Leipzig" in the search, first hit was the right street, map jumped there (shots/urban-rigger-4.png). "Found lines 0 here", as the intro had told me.
- Switched to Ortho, zoomed in on the lofts on the Weiße Elster (shots/urban-rigger-6.png). Imagery sharp enough to pick a roof edge.
- "Plan a line", one tap on the loft roof, one on the building across the river: 58 m, 25.8 m max air, water drawn in the profile, "Ground A / B 134.9 (roof) / 136.7 (roof) m" (shots/urban-rigger-8.png). It knows roof from pavement. This beats Google Earth. Two taps.
- "full view" opened a second intro dialog over the 3D view before I could see it (shots/urban-rigger-9.png). Closed it. The 3D view shows my building and the bridge (shots/urban-rigger-11.png).
- "level" on Rig A gave 1.8 m and "1.8 m above the roof — something you would build up there". Honest, that is what a post on the roof would be.
- Then "Clears every hard limit this tool checks", while the profile drew the line through the last ~9 m of building B (shots/urban-rigger-12.png).
- The "?" at Fall depth opened a whole "Rig calculator" (shots/urban-rigger-13.png). More than I asked for, but the figures make sense to a rigger.
- Dragged B to the roof edge: 50 m, 27.2 m air, and a red "50 m is under the 50 m minimum" (shots/urban-rigger-15.png). An aerial tile also turned into a brown blur right next to the line.
## S5 — Something to put in front of an owner: gave up
- Saved the line as "Lofts Nonnenstrasse" (shots/urban-rigger-16.png), pressed "share", it said "copied" (button state seen in the page; shots/urban-rigger-18.png is just after). "share line" in the side panel copies the same link.
- No export, image, PDF or print button seen on the map, in the line panel, in the full view or in the saved-spot panel. Printed the page instead: buttons and sliders on the paper, profile the size of a stamp, the line itself not on the map section (shots/urban-rigger-19-print.pdf).
- Opened the link in a clean browser, as the owner would: first the general intro about "Found lines" on top of everything (shots/urban-rigger-20.png). After closing it, map, line and profile are all there, which is good, but with "A program found this line", "Breaks a hard limit" and no name (shots/urban-rigger-21.png).
- Would send this link to a club mate at once. Not to a housing company. Back to a cropped screenshot, although a better one than before.
## Findings
### F1 — No page, image or print view for an owner
- **Type:** blocker (S5)
- **Observed:** With a saved line open, the only ways out are "share" and "share line", both copying the same link. Browser print gives the user interface: "Delete spot", sliders, a tiny profile, half a page of map credits, and a map section without the line.
- **Expected:** One sheet with map, profile, length, height above water and address, because every owner conversation starts with a plan.
- **Quote:** "Everything I need is on this screen, and I still have to crop a screenshot."
- **Evidence:** shots/urban-rigger-19-print.pdf, shots/urban-rigger-18.png
### F2 — The shared link tells the owner "Breaks a hard limit: 50 m is under the 50 m minimum"
- **Type:** blocker (S5), confusion (S2)
- **Observed:** After dragging B to the roof edge the span shows 50 m and a red box "Breaks a hard limit: 50 m is under the 50 m minimum". The recipient of the link sees the same box. Nothing says whose minimum it is. The earlier 58 m version had "offlevel by 1.8 m, over the 1.7 m allowed at this span".
- **Expected:** No red alarm for a short line I planned on purpose; city spans are often short. And 50 is not under 50.
- **Quote:** "The housing company reads 'breaks a hard limit' in red and the conversation is over."
- **Evidence:** shots/urban-rigger-15.png, shots/urban-rigger-21.png
### F3 — A hand-planned line is presented to the recipient as "A program found this line"
- **Type:** confusion
- **Observed:** Opening the shared link in a clean browser shows a box "Computed, not checked — A program found this line in elevation data." I placed both anchors by hand. The name I gave, "Lofts Nonnenstrasse", is in the link but nowhere on the recipient's screen.
- **Expected:** The name as the title, and a statement that a person planned it.
- **Quote:** "I picked those two roofs myself. Now it says a program did."
- **Evidence:** shots/urban-rigger-21.png
### F4 — The recipient first gets the general intro, not the line
- **Type:** friction
- **Observed:** The shared link opens with the dialog "Highline Finder — Highlines all over Germany, found by a program in public elevation data", covering the line and part of the panel. Its text is about found lines, filters and planning.
- **Expected:** The line first. The full view has a shorter, fitting text ("One span, measured against the public survey of the ground it crosses"), but it also covers the 3D view on first opening.
- **Quote:** "The person at the LWB closes the tab before they find the close button."
- **Evidence:** shots/urban-rigger-20.png, shots/urban-rigger-9.png
### F5 — "Clears every hard limit" while the line is drawn through the building
- **Type:** confusion
- **Observed:** B about 10 m behind the roof edge, Rig B 0.0 m, Rig A 1.8 m: the profile draws the line below the roof surface for the last ~9 m, marked only as a "10 m" no-fall zone. The text says "Clears every hard limit this tool checks."
- **Expected:** A word that the webbing lies on the roof and over its edge, because that is the first thing a rigger checks.
- **Quote:** "That line goes through the top floor, and it tells me all is fine."
- **Evidence:** shots/urban-rigger-12.png
### F6 — "Min terrain clearance" does not match the profile, and fell when the anchor was raised
- **Type:** confusion
- **Observed:** Raising Rig A from 0 to 1.8 m changed the value from 18.9 m to 16.0 m. The profile puts "16.0 m" on a dotted line that, read against its own axis (124 to 143), is about 23 m long. Cause not known; the value may belong to another point of the span.
- **Expected:** Higher anchor, same or more clearance, and a label that fits the line it stands on.
- **Quote:** "If I can see one number is off, the owner's engineer will ask about all of them."
- **Evidence:** shots/urban-rigger-9.png, shots/urban-rigger-12.png
### F7 — Roof heights are given above sea level only
- **Type:** friction
- **Observed:** "Ground A / B 134.9 (roof) / 136.7 (roof) m". No figure for the roof above the street or courtyard, and no word in the panel that these roofs are measured; that is only in the intro. "Anchors: at least one end on a roof" although both are.
- **Expected:** "Roof A about 26 m above the ground, measured", since that is what an owner recognises as their building.
- **Quote:** "Nobody at a housing company knows their roof as 134.9."
- **Evidence:** shots/urban-rigger-8.png
### F8 — An aerial tile turned into a brown blur beside the line
- **Type:** friction
- **Observed:** After dragging B, one square of the Ortho map next to the line became a dark brown smear and stayed so through saving and sharing. Not there in the recipient's browser. Seen once; may be a passing loading failure.
- **Expected:** The sharp image that was there a minute before.
- **Quote:** "And of course it is right next to my building when I take the screenshot."
- **Evidence:** shots/urban-rigger-15.png, shots/urban-rigger-18.png
