# Height data in other countries

What is open, what a browser can read, and what stands in the way. Checked on 01.01.2027 with real requests; what was only
read about is marked "not tested". Nothing of this is built. What to do with it is in [roadmap.md](roadmap.md), how
the German data is used in [measurement.md](measurement.md).

Terrain always comes from Mapterhorn, so the question per country is mostly the **surface model** (trees and buildings).
Without one, the planner can still estimate trees from Meta's canopy map, which exists everywhere.

"Known lines" are highlines and midlines recorded in Slackmap, as counted by
[Find-a-Line](https://github.com/reastdignity/Find-a-Line-WebUI) in November 2026: how much there is to plan, and to check against.

| Country | Known lines | Terrain in Mapterhorn | Surface model for a browser | Verdict |
|---|---|---|---|---|
| France | 206 | 0.5 m | 0.5 m, one service | **easy** |
| Switzerland, Liechtenstein | 115 | 0.5 m | 0.5 m, 1 km files | **easy** |
| Austria | 34 | 1 m | 1 m, 50 km files read in parts | **easy** |
| England, Wales | 167 | 1 m | 1 m | **easy** |
| Norway | 16 | 1 m | 1 m | **easy** |
| Czechia | 32 | 5 m, and displaced | 0.5 m and 2 m, one service | trees easy, **terrain too coarse** |
| Poland | 233 | 1 m, partly 5 m | 1 m, 36 MB text files | needs the proxy and a lookup |
| Slovakia | 29 | 1 m | only ZIPs of 15 to 190 GB | terrain only |
| Slovenia | 80 | 1 m | only through a viewer | terrain only |
| Italy | 7 in Trentino and South Tyrol | 2 to 10 m | South Tyrol 2.5 m | region by region |
| Spain | 191, Canaries 97 | 2 m, partly 0.5 m | 5 m | needs own tiles |
| USA | 274 | 1 m in parts | none nationwide | not now |

## Easy: no proxy, no files of our own

All of them allow requests from other websites (CORS).

**France.** IGN LiDAR HD, about 98 % of the country. WMS that returns real heights, EPSG:2154 only, "IGN - LiDAR HD",
Licence Ouverte 2.0. 12 windows of 256 m took 1 s in total. Layers `…_MNS_…` (surface), `…_MNT_…` (terrain), `…_MNH_…` (height
above ground):

    https://data.geopf.fr/wms-r/wms?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&LAYERS=IGNF_LIDAR-HD_MNS_ELEVATION.ELEVATIONGRIDCOVERAGE.LAMB93&STYLES=&CRS=EPSG:2154&BBOX=970353,6299678,970865,6300190&WIDTH=512&HEIGHT=512&FORMAT=image/geotiff

- A gap answers 200 with every cell at -9999. Connections drop now and then, so it needs a retry and a timeout.
- Photo: WMTS `https://data.geopf.fr/wmts`, layer `ORTHOIMAGERY.ORTHOPHOTOS`.

**Switzerland and Liechtenstein.** swissSURFACE3D Raster, 0.5 m, EPSG:2056, "© swisstopo". The file name holds the year, so
each square is looked up first and the newest taken; then 3 to 5 partial reads, up to 6.5 MB for 512 m:
`https://data.geo.admin.ch/api/stac/v1/collections/ch.swisstopo.swisssurface3d-raster/items?bbox=…`

- Power lines and masts are left out of the model.
- Photo: SWISSIMAGE, WMTS.

**Austria.** BEV ALS-DSM, 1 m, EPSG:3035, CC BY 4.0. 55 files, 3 partial reads and about 2 MB for 512 m, 1 to 2 s:
`https://data.bev.gv.at/download/ALS/DSM/20250915/ALS_DSM_CRS3035RES50000mN{N}E{E}.tif`

- The date in the address changes with every edition. Flights are from 2006 to 2024.
- Photo: basemap.at, WMTS, up to zoom 19.
- No open national set of protected areas found; OpenStreetMap has them, as in Germany.

**England, Wales, Norway.** No open aerial photos in any of them.

- England: WCS 2.0.1, EPSG:27700, Open Government Licence v3, answers 500 outside its coverage.
  `https://environment.data.gov.uk/spatialdata/lidar-composite-digital-surface-model-first-return-dsm-1m/wcs`, coverage
  `df4e3ec3-315e-48aa-aaaf-b5ae74d7b2bb__Lidar_Composite_Elevation_FZ_DSM_1m`, axes `E` and `N`.
- Wales: one file of 52 GB, read in parts, EPSG:27700, the same licence:
  `https://dmwproductionblob.blob.core.windows.net/cogs/lidar/wales_dsm_32bit_cog.tif`. Covers the sea cliffs tried in Pembroke.
- Norway: WCS 1.0.0 in EPSG:25833, the app's own projection, CC BY 4.0, "©Kartverket". Empty cells are 0.
  `https://wcs.geonorge.no/skwms1/wcs.hoyde-dom-nhm-25833`, coverage `nhm_dom_topo_25833`.

## Czechia

Two faults of the terrain in Mapterhorn, which takes the survey's older 5 m model (DMR 4G):

- **Towers are missing.** The survey's newer 2 m model (DMR 5G) is up to 29 m higher at Adršpach; one tower top is 587 m
  instead of 562 m.
- **It lies about 3 m too far east and 3 to 4 m too far north.** Measured against the survey's own model at Adršpach, in
  the Giant Mountains and at Pálava; the spread of the differences falls from 0.56 to 1.13 m down to 0.13 to 0.46 m once
  shifted. The same calculation in Brandenburg gives no shift and 0.02 m.

So the surface model must not be compared with Mapterhorn: every cliff edge would grow false trees. The survey (ČÚZK, CC BY 4.0)
serves everything from one address, already in UTM 33, about 1 s per window:

    https://ags.cuzk.gov.cz/arcgis2/rest/services/dmr5g/ImageServer/exportImage?bbox=431721,5626412,432021,5626712&bboxSR=32633&imageSR=32633&size=150,150&format=tiff&pixelType=F32&interpolation=RSP_BilinearInterpolation&noData=-9999&f=image

- `dmr5g` terrain 2 m, `dmp` surface 0.5 m from photos, `dmp1g` surface 2 m from laser scans of 2009 to 2013.
- Without `noData=-9999` everything outside the country is 0 m high.
- `dmp` fails in narrow gorges, where it lies up to 29 m below the ground. Good for trees, never for rock.
- A new scan with 15 to 20 points per m² is flown from 2026 to 2029 (not tested).

The clean way is to get DMR 5G into Mapterhorn: same licence, 20,308 files, roughly 75 GB.

## Poland, Slovakia, Slovenia

- **Poland** (GUGiK): an index per year names the file, and each file is a text grid of about 36 MB. Neither allows other
  websites. The surface WCS answers 200 with a white picture when asked for a TIFF.
- **Slovakia** (ÚGKK SR, CC BY 4.0): one compressed TIFF per ZIP, so no partial reads. Its WCS was down for maintenance that
  day; if it serves the surface model, Slovakia becomes easy.
- **Slovenia** (CC BY 4.0): publishes tree heights directly, from 2023 to 2025, but only through <https://clss.si/>. Whether
  a download there has a plain address needs a person to try.

## Italy

No national source. South Tyrol is easy (WCS, 2.5 m). Trentino and Friuli have 0.5 m surface models that would have to be
fetched once and hosted here (Friuli not tested). Mapterhorn has only 10 m at Finale, in Friuli and in most of Veneto, too
coarse for rock.

## How good is the terrain at rock?

The highest ground in Mapterhorn within 40 m of up to 120 mapped summits per region, against their mapped height:

| Region | More than 5 m too low | More than 30 m |
|---|---|---|
| Saxon Switzerland | 3 % | 0 % |
| Allgäu, Berchtesgaden | 9 % | 0 % |
| Switzerland, 2 regions | 2 % | 0 to 2 % |
| Austria, 5 regions | 1 to 8 % | 0 to 3 % |
| France, 2 regions | 5 % | 0 to 1 % |
| Slovenia, Julian Alps | 3 % | 0 % |
| Slovakia, High Tatras | 8 % | 3 % |
| South Tyrol, 31 summits | 29 % | 6 % |

Only sharp towers get cut off, and the French, Austrian, Swiss, Slovenian and Slovak terrain is about as good as the
German. It happens where laser points on steep rock were taken for something other than ground. A surface model far above
the terrain on bare rock would be the sign.

## The search abroad

It runs without a change: one 8 km square took 112 s at Lauterbrunnen, 87 s at the Rax and 57 s in the Ardèche. Roads and
buildings were missing there, because they come from the German extract.

**Storage is the limit, not computing.** Cloudflare's free plan holds 10 GB, of which 6.5 GB are used.

| | Squares | Computing | Results stored as today |
|---|---|---|---|
| Switzerland | 720 | 20 h | 3 GB |
| Austria | 1,450 | 40 h | 7 to 10 GB |
| France | 9,000 | 140 h | 15 GB or more |

About 2.9 GB of the 6.5 are results of earlier search versions, which no square needs any more. Beyond that, only the lines
good enough to be shown could be stored.
