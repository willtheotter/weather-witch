# Weather Witch: building a weather app on 29 free APIs

*A [Light Me Up Studios](https://lightmeupwill.com/) case study. Live: [weatherwitch.app](https://weatherwitch.app) · [APIs & Data page](https://weatherwitch.app/?tab=data)*

## Overview

Weather Witch is built entirely on free, public data: government science agencies, universities and a few open projects. Its APIs & Data page lists every outside API it reads, what each one is for, how often we ask, and the terms we use it under.

Some requests go straight from your browser to the source. The rest, including every forecast, go through a small Cloudflare Worker of ours: it holds the secret keys, sends the identifying User-Agent some services ask for, and caches answers so many readers share one request.

- **29** sources from 26 organizations
- **8** called straight from the browser, **14** through a Cloudflare Worker, **6** as map tiles, **1** preloaded into the Worker’s database
- **2** need keys, which live only in the Worker’s secrets

## Results

- **100** Lighthouse accessibility score on Now and Maps, phone and desktop (preview deploy)
- **100.56 kB** gzipped JavaScript and CSS for the first page, under a 101 kB budget
- **102.6 → 21.2 kB** gzipped chart code after replacing Recharts with uPlot, with a table view for every chart
- **≈3,660** Open-Meteo calls a day for shared map grids, the same however many people open the map
- **530 + 53** unit tests (app and both Workers) and end-to-end tests, the end-to-end ones on recorded data so they spend no API quota
- **0** API keys in the browser: every keyed source runs through the Worker

*Measured December 19, 2026.*

## Stack

- React 18 and Vite 8, with self-hosted fonts
- MapLibre GL with OpenFreeMap vector tiles
- uPlot for charts, each with an accessible table
- TypeScript adapters for every data source, with timeouts, retries, TTL caches and in-flight dedupe
- Cloudflare Workers, Cache API and D1 for the proxy, budgets and archives

## How the data flows

1. Your browser asks open APIs directly when they allow it and caching them centrally wouldn’t help much (USGS earthquakes, NASA EONET, NIFC fires, NOAA tides and river points). Each answer is cached in the page for a set time, and identical requests in flight are merged.
2. Everything else goes to our Worker at api.weatherwitch.app: forecasts (Open-Meteo), anything that needs a key (NASA FIRMS, AirNow) or a User-Agent (National Weather Service), and anything that needs a lot of shaping (station records, water, wind). Keys live only in the Worker’s secrets.
3. The Worker caches each answer at the edge, so readers served by the same Cloudflare data center share one upstream call per place, and it keeps a daily budget against Open-Meteo’s free limit.
4. Large archives (NOAA storm events since 2011, hurricane tracks since 1950) are loaded into the Worker’s database ahead of time, so looking them up costs no outside call.
5. Map tiles (base maps, radar, terrain) are loaded by the map itself, straight from each tile server.

Every provider has one adapter with shared timeouts, retries, a cache lifetime suited to how often its data changes (one minute for alerts, a day for the drought map), and merging of identical requests in flight. A source that fails shows a “Couldn’t load …” notice while the rest of the page carries on.

## Sources

| Source | Used for | Route | Free limit | License |
|---|---|---|---|---|
| [Open-Meteo](https://open-meteo.com/) | The forecast, model comparisons and ensembles, the daily record since 1940, air quality and pollen, marine and river-flow forecasts, climate projections, place search and elevation. | Through our Worker | Under 10,000 calls a day, 5,000 an hour and 600 a minute, per IP, for non-commercial use. | CC BY 4.0 |
| [Applied Climate Information System (ACIS)](https://www.rcc-acis.org/) | Weather-station records for this day in history and the climate normals, back to the 1800s where a station has them. | Through our Worker | No published limit that we could confirm. | US government data |
| [National Weather Service API](https://www.weather.gov/) | Active watches, warnings and advisories for your place, and the alert areas on the map. | Through our Worker | Not public. Requests must carry a User-Agent that identifies the app and a contact. | Public domain (US government) |
| [WPC surface analysis and forecast fronts](https://www.wpc.ncep.noaa.gov/national_forecast/natfcst.php) | Warm, cold, stationary and occluded fronts, troughs, and highs and lows on the map: now, for the next three days, and in past storms (Storm replay, from the IEM text archive). | Through our Worker | No published limit. The NWS API asks clients to identify themselves with a User-Agent and not to poll faster than products change. | Public domain (US government) |
| [Storm Prediction Center outlooks](https://www.spc.noaa.gov/) | The severe thunderstorm outlook (thunderstorms to high risk) and the fire weather outlook (elevated to extremely critical, and dry thunderstorms) on the map, for the next three and two days. | From your browser | No published limit. | Public domain (US government) |
| [WPC excessive rainfall outlook](https://www.wpc.ncep.noaa.gov/qpf/excessive_rainfall_outlook_ero.php) | The chance of rain heavy enough to cause flash flooding, marginal to high risk, for the next three days on the map. | From your browser | No published limit. | Public domain (US government) |
| [NWS station observations and storm reports](https://mapservices.weather.noaa.gov/vector/rest/services/obs) | The latest reading at airports, buoys and ships (temperature, wind, pressure, sea temperature and waves), and the last 24 hours of storm reports, on the map. | From your browser | No published limit. | Public domain (US government) |
| [Climate Prediction Center outlooks](https://www.cpc.ncep.noaa.gov/) | Seasonal temperature and precipitation outlooks, and the El Niño index. | Through our Worker | No published limit that we could confirm. | Public domain (US government) |
| [GFS model on AWS Open Data](https://registry.opendata.aws/noaa-gfs-bdp-pds/) | The global wind field behind the animated wind on the map. | Through our Worker | No published limit that we could confirm. | Public domain (US government) |
| [Iowa Environmental Mesonet](https://mesonet.agron.iastate.edu/) | US radar (NEXRAD mosaic), the next three hours of HRRR model radar, satellite clouds, a drought-map fallback, archived radar for Storm replay, and the text archive of past WPC fronts. | Map tiles | No published limit. | Public domain |
| [RainViewer](https://www.rainviewer.com/) | Radar outside the United States: the last two hours, in 10-minute steps. | Map tiles | 100 requests a minute per IP, map zoom up to 7, past frames only (since January 2026). Personal, educational and small-scale community use. | Free API with attribution |
| [FIRMS](https://firms.modaps.eosdis.nasa.gov/) | Satellite heat detections from active fires in the last day, and archived detections for past fires in Storm replay. | Through our Worker | 5,000 transactions every 10 minutes per MAP_KEY. | NASA open data |
| [Wildland Fire Interagency Geospatial Services (WFIGS)](https://data-nifc.opendata.arcgis.com/) | Wildfire incidents and their mapped perimeters, now and back to 2021. | From your browser | No published limit that we could confirm. | US government open data |
| [Earthquake feeds](https://earthquake.usgs.gov/) | Earthquakes from the past week, worldwide. | From your browser | No published limit. The feeds are static files, refreshed every minute. | Public domain (US government) |
| [EONET](https://eonet.gsfc.nasa.gov/) | Natural events around the world: volcanoes, storms, dust and more. | From your browser | No published limit. | NASA open data (for information, not official) |
| [National Hurricane Center](https://www.nhc.noaa.gov/) | Active tropical storms and hurricanes, with their forecast cones. | Through our Worker | No published limit that we could confirm. | Public domain (US government) |
| [US Drought Monitor](https://droughtmonitor.unl.edu/) | This week’s drought map, and each county’s weekly drought history since 2000. | Through our Worker | No published limit. | Free with credit |
| [Storm Events Database and IBTrACS](https://www.ncei.noaa.gov/) | Significant storms near you since 2011 (any deaths, injuries or $1M+ damage), and Atlantic and East Pacific hurricane tracks since 1950. | Preloaded archive | Bulk files, downloaded ahead of time. No live calls. | Public domain (US government) |
| [USGS Water Data](https://waterdata.usgs.gov/) | River and stream gauges: flow now, the past week and the normal range. | Through our Worker | Rate-limited per key; a free key raises the limit. The numbers are on a page we couldn’t read. | Public domain (US government) |
| [National Water Prediction Service](https://water.noaa.gov/) | River forecasts and flood stages at forecast points. | From your browser | No published limit that we could confirm. | Public domain (US government) |
| [Tides and Currents](https://tidesandcurrents.noaa.gov/) | High and low tides at the nearest station, and tide stations on the map with their next tides. | From your browser | Throttled, with no published numbers; NOAA asks for pauses between calls. | Public domain (US government) |
| [SNOTEL and reservoirs (AWDB)](https://www.nrcs.usda.gov/) | Snowpack at mountain sites and western reservoir storage. | Through our Worker | No published limit that we could confirm. | Public domain (US government) |
| [California Data Exchange Center](https://cdec.water.ca.gov/) | California reservoirs and snow, with last year for comparison. | Through our Worker | No published limit that we could confirm. | California state open data |
| [AirNow](https://www.airnow.gov/) | Measured air quality at the nearest monitor, and every monitor on the map. | Through our Worker | An hourly cap per key, set for each service; AirNow asks apps to cache rather than poll. | Preliminary data, not for regulatory use |
| [Mauna Loa CO₂ record](https://gml.noaa.gov/ccgg/trends/) | Monthly carbon dioxide at Mauna Loa since 1958. | Through our Worker | A single text file, fetched once a day. | Public domain (US government), cite NOAA GML |
| [OpenFreeMap](https://openfreemap.org/) | The default vector base map. | Map tiles | No limit on map views or requests. Commercial use allowed. | ODbL (map data) |
| [Esri basemaps](https://www.esri.com/) | Satellite imagery and the topographic, light gray and dark gray styles, when you pick them. | Map tiles | Terms page needs JavaScript; not confirmed. | Esri terms of use |
| [The National Map](https://www.usgs.gov/programs/national-geospatial-program/national-map) | The US topographic map style. | Map tiles | No published limit. | Public domain (US government) |
| [Terrain Tiles on AWS Open Data](https://registry.opendata.aws/terrain-tiles/) | Elevation for relief shading and the 3D terrain view. | Map tiles | No published limit that we could confirm. | Mixed open licenses (see the registry) |

Terms and limits were read on each provider’s own pages on December 17, 2026. 12 could not be confirmed (the page needed a login or JavaScript) and are marked as such on the live page.

## Lessons learned

### Upstream formats change without notice

The Drought Monitor’s county history switched its field names from D1 to d1. Nothing errored; the timeline just showed zero drought. Every adapter now has a test against a recorded response, and cache keys carry a version so a fix replaces old answers instead of waiting them out.

### A station list can look right and be wrong

The nearest long-record station to Denver had data for 1949–65 and from 2025, with a 60-year hole. The Worker now checks that a station’s record is at least 80% complete before using it, tries the next one if not, and remembers its choice for a week.

### A shared cache beats a per-reader allowance

Open-Meteo allows 10,000 calls a day per IP. Sending forecasts through our Worker puts every reader on one allowance, but the edge cache means a thousand readers in one city cost about one call per Cloudflare data center every ten minutes, not a thousand. The Worker meters what it spends in its database and stops the expensive map grids (one call per grid point) at half the day’s allowance, so single forecasts keep room.

### Some APIs need a server, but only a thin one

FIRMS and AirNow need keys, and the Weather Service asks for a User-Agent that browsers won’t let a page set. A small Worker with keys in its secrets covers all three. Sources it can’t improve on, like the earthquake feeds (static files on a CDN), stay in the browser.

### Free terms change, so plan for a second source

RainViewer ended its free future radar and capped zoom in 2026. Because radar sat behind one adapter, US radar moved to NOAA NEXRAD and the HRRR model via the Iowa Environmental Mesonet without touching the map code.

### “No data” is not zero

Pollen data exists only for Europe. Outside it the page says pollen isn’t available rather than showing a reassuring zero. A failed source gets a visible “Couldn’t load …” notice, and the rest of the page carries on.

### Charts are data too

Moving every chart from Recharts to uPlot cut about 80 kB (gzipped) from the pages that draw them. Each chart has a table view, so the numbers are there for screen readers and for anyone who wants them.
