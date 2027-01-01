# Related work — the tools people already use to find lines

Surveyed November 2026, from the community's own forums and pages rather than from search-engine
summaries; every URL here was opened. Find-a-Line and HiLo Profiler were added in December 2026, from
their repositories. Slackmap, Find-a-Line and the groups were checked again in
January 2027. This is the *community* neighbourhood — spot databases and the habits that stand in for them. The technical neighbours are at the end.

## Find-a-Line: the direct competitor, and it covers Germany

**Find-a-Line** — <https://findaline.lukawski.org>, code at
<https://github.com/reastdignity/Find-a-Line-WebUI> (Apache 2.0, started October 2026, based on
<https://github.com/ptarmagain/Find-a-Line>) — searches a circle the user draws, worldwide, and shows
the lines it finds with profile, 3D view, filters and favourites. Its introduction for users is
<https://github.com/reastdignity/Find-a-Line-WebUI/blob/main/getting-started.md>. Everything here is
from its documentation; its results have not been compared with this project's yet.

| | Find-a-Line | This project |
|---|---|---|
| Search | On request, anywhere, as a job on a server or on the user's own computer | Precomputed; the planner measures any line in Germany at once |
| German terrain | 1 m in every state but Thuringia (30 m) | 1 m in all sixteen states |
| German surface model | 1 m, every state but Schleswig-Holstein and Thuringia | The same states, read from the surveys directly; the other two estimated from a canopy map |
| Clearance | Formula with a 6 m leash fall, or an elastic webbing model | Sag and fall depth per line, with a rig calculator |
| Backup fall | Says plainly that it is not checked | Calculated by the rig calculator |
| Getting in | GitHub or Google sign-in, possibly approval by hand; or a local install | A link, no account |

Since December 2026 its public server limits a search to 200 km² and lines to 3000 m. Its terrain list also
has Austria, Switzerland, Czechia, Poland, France, Slovakia and Slovenia; a precomputed map exists for
Slovakia only. Its survey of height data in 331 regions (`docs/source-survey/sources.json`, Apache 2.0) is the best
index for going abroad: [other-countries.md](other-countries.md).

Worth learning from: it searches any place on request, its getting-started page walks a highliner
through a first search with pictures, it marks anchors one can walk to, lists all lines from one anchor, and has
a "report this line" (<https://github.com/reastdignity/Find-a-Line-WebUI/blob/main/docs/using-the-app.md>).

Its author introduced it in SlackChat on 30.11.2026 (<https://www.facebook.com/groups/slackchat/posts/40336519215995133/>),
with 78 reactions and 31 comments by 01.01.2027. Without an account only three comments can be read:

- **Without filters the result is useless.** One search came back full of lines low over the ground and in trees, none of them
  riggable, and the commenter asked which settings give good results. Good defaults matter more than many filters.
- **Searching on request keeps the area small**, and another commenter calls that the flaw of the approach. Here everything is
  computed beforehand, which is the answer to it.
- The author agrees on what is hard: finding lines is easy, showing them sensibly is not. They plan what this project has for
  Germany, whole countries computed beforehand with counts per square kilometre.
- They measure their search against Slackmap and find 40 to 50 % of the lines there again.

## HighlineScout, and why it skipped Germany

**HighlineScout** — <https://highlinescout.com>, "The smarter way to scout your next line" — computes
candidate highline spots from terrain data, which is this project's premise. It is Spanish, built
because of access pressure: *"In Spain we are a bit in constant trouble with the law because of
highlining. And then we get kicked out A LOT."*

Two German commenters asked its author to add Germany. His answer, in full:

> I still work on it sometimes, germany tho it's an issue as the finest topographical data freely
> available is at 20m resolution, which is not great, i might try to add it, but I don't expect
> great results

(<https://www.reddit.com/r/Slackline/comments/1v12xoh/>)

That premise is wrong, and the correction is the whole reason this project exists: Brandenburg
publishes a 1 m bare-earth DGM and a 0.2 m surface model as open data, and twelve other states
publish comparable LiDAR. HighlineScout abandoned the country on a twenty-fold
misreading of what the surveys give away — and there is demonstrated German demand sitting unanswered
in that thread.

## HiLo Profiler: the same planner idea, smaller

**HiLo Profiler** — <https://vizsim.github.io/hilo_profiler>, code at
<https://github.com/vizsim/hilo_profiler> (no licence declared, so ideas only, no code) — draws a
route between clicked points and shows its elevation profile with the buildings it crosses. Terrain is
Mapterhorn at about 6 m a pixel, buildings are OpenStreetMap's. No sag, no trees, no clearance. The
ideas worth taking are in [roadmap.md](roadmap.md).

## Every spot database is crowd-sourced, and every one of them is starved

| Tool | What it is | What it lacks |
|---|---|---|
| **Slackmap (ISA)** <https://www.slacklineinternational.org/slackmap/> | The community's canonical world map of spots, with restriction levels, run by the ISA Nature and Access Commission | Only what someone entered, with anchors "sometimes 200 m off". Since late 2026 it has a 3D mode with a terrain profile and measured numbers; finding possible lines is ruled out there as "Not needed" (<https://raw.githubusercontent.com/International-Slackline-Association/isa/main/slackmap/docs/3d-mode.md>). So the search complements it, and the planners begin to overlap. |
| **SlackMap (iOS)** <https://apps.apple.com/it/app/slackmap/id6751760457> | Separate iPhone app: community spots, two picked anchor points, ratings, following | New, essentially unreviewed; its relationship to the ISA map is unclear |
| **Slackspot (Gibbon)** <https://slackspot.gibbon-slacklines.com/> | Manufacturer-run spot directory | Account required past browsing; no sign of current activity |
| **Deutscher Slacklineverband** <https://deutscherslacklineverband.org/> | The German national body | Its `Basics > Highlines` page reads, in full: *"Hier gibt es bald alle Infos zum Thema Highlines!"* Its one working highline tool is a Luftamt registration form, Bavaria only. No spot data of any kind. |
| **Google Earth / Street View** | What people genuinely scout with today | No ground elevation under the span, no canopy or building height, no length without measuring by hand |

## Groups: what people really use, and where a link gets posted

Asking people is how spots are found, and it happens in groups. The DSV says that nearly every larger city has an
active community, organised *"meist über Messengergruppen oder auch Facebook"*
(<https://deutscherslacklineverband.org/basics/rodeolines/>). The worldwide Facebook group SlackChat has more
than 7,000 members (<https://www.balancecommunity.com/pages/community>, undated). Of the clubs on the DSV's list,
some link a Facebook page or group, others Instagram only
(<https://deutscherslacklineverband.org/vereine/>, January 2027). How active the groups still are cannot be seen
without an account.

- **Not a rival.** A group answers what no map knows: whether it is allowed, who has been there, who comes along. It
  is bad at overview, at searching, and at numbers. The best this project can do is to give the conversation a link
  to one measured line.
- **The likeliest way in.** A post with the bare link brings strangers, on phones, into the browser built into the
  Facebook app. So the preview card matters, and lines kept there are not found again in the phone's own browser.
- **Some of it is closed on purpose.** The club in Halle gives what one needs to know about highlining at Löbejün only
  in a closed group (<https://slackliner-halle.jimdoweb.com/mehr-2/spots/>).

## Where crowd-sourcing ends up

The adjacent sports show it. Mountain Project (<https://mountainproject.com/about>)
has corrections stuck behind unreachable volunteer admins. A paragliding site closed years earlier
kept reappearing downstream in Windy after being deleted upstream, and pilots were still trying to
find ground that was off-limits
(<https://community.windy.com/topic/14987/paragliding-spots-that-have-been-deleted-in-paragliding-earth-still-appear-in-windy>).
A measured, regenerable dataset does not have that failure mode, and none of these incumbents
compete with it.

## Two gaps nobody is in

- **Nobody serves the person at the receiving end.** Every tool above is built for whoever is
  deciding where to rig. Not one has anything for the friend who was sent a location and has to
  decide whether to spend their Saturday on it — which is this product's main arrival.
- **No spot database measures.** Every one is a list of places someone typed in. The
  numbers — length, clearance, exposure, what the ground does between the anchors — are not in any
  of them.

## The constituency that does not want a database at all

Worth recording because it cuts the other way: *"Legal is the biggest issue. Most spots are small and
not super legal so they are kept secret. I've had great spots get ruined once someone found it,
reported it to park rangers and had it removed."*
(<https://www.reddit.com/r/Slackline/comments/1pgrgrn/>)

A tool with no accounts, no submissions and no server-side record of what anyone looked at sits on
that person's side by construction — a line lives in a URL and goes to exactly the people it is sent
to. That is currently an accident of the architecture rather than something the product says.

## Where the urban half would land

The Leipzig club has spent years failing to get a city spot: *"Wir sind auf der Suche nach Spots,
waren schon in Verbindung mit der LWB und den Vermietern der Lofts in der Nonnenstraße. Bisher hatten
wir noch nicht so richtig Erfolg."* Their fallback ideas are concrete posts on roof structures and
wooden T-bars clamped into windows — neither of which an LoD1 roof height can express.
(<https://www.l-iz.de/sport/weitere/2020/08/Eine-Line-ziehen-macht-gluecklich-und-gesund-Slacklinen-in-Leipzig-342172>)

## Technical neighbours

Surveyed October 2026: tools from other fields that solve part of the same problem.

- **SEILAPLAN** (<https://github.com/piMoll/SEILAPLAN>) lays out forestry cable cranes: a real cable curve
  over a terrain profile, a ground clearance alarm, anchor forces. Peer-reviewed and open source.
- **PLS-CADD** plans power lines. It tests a wire under many loads of wind, ice and temperature, never in
  one position, against a vegetation point cloud.
- **Skitourenguru** publishes an automated terrain score as a map, for a decision where being wrong hurts.
  It has what this project lacks: a published model, an independent validation, and a way to report errors.
- **The ISA's backup fall simulator**
  (<https://data.slacklineinternational.org/publications/highline/backup-fall/>) knows how far you fall,
  but takes the ground as one flat number. It has no licence, so nothing may be copied from it.
- **CalTopo** has the 1 m terrain for part of Germany, but no canopy heights. It accepts external map
  sources, so potential lines could be published into it.
