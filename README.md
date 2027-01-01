# Highline Finder

Find or plan a [highline](https://en.wikipedia.org/wiki/Slacklining#Highlining) anywhere in Germany, measured
against the public survey of the ground it crosses: <https://highline-finder.org/>

- Search for a place or paste coordinates, then set two anchors. You get length, height above ground,
  clearance along the whole sagging line, no-fall zones, roads underneath, and a 3D view.
- The link is the line: whoever opens it sees the same view and can move the anchors.
- Terrain is 1 m survey data in every state. Trees and roofs are measured too, except in
  Schleswig-Holstein, where they are estimated.
- About 890,000 lines all over Germany, found by a program and checked by nobody. Zoomed out they are
  drawn as heat, zoomed in one by one, with filters for length, exposure, trees and fall depth.
- **Developer mode**, at the bottom of the guide, adds 3,317 urban lines (an end on a roof) near Berlin, and planning in
  France, Switzerland, Liechtenstein, Austria, England, Wales and Norway with heights only.

**A line that measures well is a geometric possibility, nothing more.** Nothing here checks anchor
strength, land ownership, access or nature protection. Rigging needs real anchor engineering and the
landowner's permission.

Lines you keep (**My lines**) stay in your browser. Spots can be marked secret, which hides them until
you ask for them, and encrypted with a password. See [`src/web/vault.ts`](src/web/vault.ts).

## Development

```bash
npm install
npm run dev           # the site, with developer mode on
npm test              # unit + integration tests
npm run typecheck
npm run build         # static bundle in dist/
npm run traffic       # today's requests against the free daily limit
```

A push to `main` deploys the site to Cloudflare (`site/`), and the proxy in `proxy/` when it changed. The old
address on GitHub Pages only forwards (`bridge/`). The potential lines are published separately, so none of this needs the search pipeline.

## Documentation

- [How a line is measured](docs/measurement.md): height data, sag, clearances, and what the numbers do not say
- [The search pipeline](docs/pipeline.md): how lines are found, running it, rebuilding the OpenStreetMap data
- [Height data in other countries](docs/other-countries.md): what is open and readable, nothing of it built yet
- [Roadmap](docs/roadmap.md)
- [Related work](docs/related-work.md): other tools and spot databases
- [Synthetic users](docs/synthetic-users/brief.md): invented personas used to test the site

## Attribution

Elevation, buildings and aerial photos come from the German state surveys and the BKG, the terrain by way
of Mapterhorn, canopy estimates from Meta and WRI, roads, water and place names from © OpenStreetMap contributors (ODbL). Naming them is
a licence condition; the credits for what is in view are on the map.
