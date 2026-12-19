# Weather Witch

Current weather, forecasts, maps and weather history. Made for Los Angeles, usable anywhere.

## Run the app

```bash
npm install
npm run dev
npm test
```

It works with no configuration, calling the public APIs straight from the browser. To turn on the
backend features, copy `.env.example` to `.env.local` and fill it in (see below).

### Mock data (the default for `npm run dev` and tests)

`npm run dev` answers every data request from recordings in `mock/recorded/`, so working on the
app never spends the APIs' quotas. A yellow **MOCK DATA** badge shows at the top of the page.
Dates in a recording move forward to today, and coordinates follow the place you pick, so any city
works. Map tiles (basemap, radar and satellite images) still load live: they're free and keyless.

| Command | Data |
| --- | --- |
| `npm run dev` | mock (recordings) |
| `npm run dev:live` | live APIs |
| `npm run dev:record` | live, and each new kind of request is saved to `mock/recorded/` |
| `npm run build` | live (set `VITE_DATA_MODE=mock` to build a mock copy for end-to-end tests) |

To add a recording, run `npm run dev:record` on port 5173 (the Worker only allows that origin),
visit the page, then `node mock/trim.mjs` to keep files small. `node mock/seed.mjs <url> <file>`
adds one from a file without going online. Unit tests can't reach the network at all: `test/setup.js`
fails any request a test didn't stub. `npm run check` runs lint, types, tests, build and the size
budget.

`npm run test:e2e` runs the Playwright tests (`e2e/`) on a desktop and a phone viewport against a
mock-mode dev server: full screen and its iPhone overlay fallback, every preset, layer toggles,
opacity and Refresh, shared links (preset, layers, point, time, full screen), the phone bottom bar,
the skip link, the shared temperature grid and the dev budget banner. First run:
`npx playwright install chromium`. `npm run screenshots` saves the preset screenshots.

## What's in it

**Now**: current conditions, NWS alerts, the witch's reading (a plain-language summary; AI-written when
the backend is on), local signals, the microclimate strip, today compared with every year since 1940, rain
in 15-minute steps for the next 3 hours ("starting around 2:30, lasting about 45 minutes"; native high
resolution in the US and central Europe, interpolated elsewhere), and notifications.

**Local signals** (`src/lib/signals.js`) run only where they matter:

| Signal | Where | Rule of thumb |
| --- | --- | --- |
| Santa Ana winds | Southern California | Offshore (N to E) wind, gusts 25+ mph, humidity 30% or lower, 3+ hours |
| Fire weather | Everywhere | Fosberg Fire Weather Index; a red flag warning forces "high" |
| Marine layer | California coast | Low cloud 60%+ at 6 AM; burn-off is the first hour under 40% |
| Lake-effect snow | Great Lakes | Snow with W to NW wind at or below 34 °F, 1+ inch total |
| Monsoon storms | Desert Southwest, June to September | Thunderstorm codes in the next 72 hours |
| Heat and freeze | Everywhere | Highs 95 °F+, lows 32 °F or lower |

Add a region by adding a box to `REGIONS` and a detector function.

**Forecast**: 48-hour chart, 16 days, and a confidence rating per day from how closely the European,
American, German and Canadian models agree. A table compares the models day by day. Also:
- **Range of outcomes**: all 51 runs of the ECMWF ensemble become a likely range for each day's high and
  real probabilities. You set the thresholds ("chance of 90°+", "chance of a quarter inch").
- **Santa Ana outlook**: the share of ensemble runs showing dry offshore winds on each of the next 10 days
  (Southern California only).
- **Track record**: the Worker logs each day's forecast and checks it against what happened, showing how
  often highs landed within 3°F, the average miss, warm or cool bias, and rain-call accuracy at 1 to 7 days
  ahead. An optional toggle corrects the 7-day highs for the local bias.
- **Season ahead**: the current El Niño or La Niña phase, how past winters of each phase went here, and
  NOAA's three-month outlook for US locations.

**Maps** (base map tiles from Esri, no key needed): rain (past radar plus 12 hours of forecast on one slider), wind particles, temperature,
smoke (PM2.5), snow depth, fires (NIFC perimeters, plus NASA satellite detections via the backend) and
drought.

**Fire**: an unofficial 7-day fire danger outlook (the Fosberg fire weather index, adjusted for days since
meaningful rain, and raised under red flag warnings), the Santa Ana outlook, active wildfires within 250 km
with size, containment and a 12-hour wind-push arrow for each, a 4-day smoke forecast, and acres burned
nearby by year.

**Environment**:
- **Air**: a 5-day AQI forecast, each pollutant against the WHO guideline with a plain explanation, the
  high-UV window, and pollen (Europe only).
- **Water**: rain against evaporation demand, topsoil and root-zone moisture, and the nearest river's flow
  forecast (GloFAS).
- **Ocean**: sea temperature and waves for coastal places.
- **Climate**: warming stripes for this exact place, and the Mauna Loa CO₂ record (via the Worker).
- **How it works**: short explainers on Santa Anas, the marine layer, atmospheric rivers, El Niño, fire
  weather, ozone, evaporation and the stripes.

**Learn**: a self-paced environmental science course of nine lessons in four units: the atmosphere;
water and oceans; climate and change; and people, fire and life. Each lesson has objectives, a short
reading, key terms, a live lab that uses today's real data for the selected place (dew point, pressure,
wind, water balance, sea temperature, local warming trend, air quality, fire weather, microclimates), and a
4-question quiz. Passing with 3 of 4 completes the lesson. There are also spaced-repetition flashcards, a
randomized practice test, a searchable glossary and further reading from NOAA, NASA, USGS and EPA.
Progress is saved on the device. Course content lives in `src/data/curriculum.js`; add a lesson by adding
it there and listing its id in a unit.

**Past**:
- **On this day**: records, the same date 1 to 75 years ago, and events.
- **Records**: automatic top-10 lists for any place on Earth (hottest days, coldest nights, wettest days and
  storms, windiest days, longest heat waves and dry spells).
- **Major events**: LA highlights plus NOAA records near any US place.
- **Days like today**: the closest analog days since 1940 and what followed them.
- **Rain season** and **Climate trend**.
- **Fires, storms, drought**: past wildfire perimeters by year, hurricane tracks that passed nearby, and the
  county drought timeline since 2000.
- **Your dates**: the weather on birthdays, weddings and other personal dates.
- **Look up dates**.

Every event, from any list, opens with its rankings at that spot (for example, "the 3rd wettest day here
since 1940"), a day-by-day chart, and an hour-by-hour replay on the map of rain, gusts or temperature.

**Also**: saved and recent places (kept on your device; there are no accounts), shareable links, remembered
settings, light and dark themes, offline support for the last forecast, and an installable app.

## Backend: weather-witch-api (Cloudflare Worker)

The Worker in `worker/` uses the studio's existing `lightmeup-db` D1 database. Its
tables are prefixed `weather_` and tracked in their own migrations table.

It provides:

- A caching proxy for Open-Meteo (`/om/...`). One upstream call serves every visitor, which keeps you
  within free limits, and setting `OPEN_METEO_API_KEY` switches to the commercial API with no app changes.
  Long climate-record requests are snapped to weekly so they cache well.
- `POST /reading`: the AI-written reading, cached per place per hour.
- `/events/near` and `/events/on-this-day`: NOAA Storm Events.
- `/fires/hotspots`: NASA FIRMS detections.
- `GET /conditions?lat=&lon=`: a compact verdict for other apps (below).
- `GET /verification`: the forecast track record. A daily cron (13:00 UTC) logs forecasts for every place
  viewed in the last 30 days, plus the six LA microclimate zones, and fills in what happened once the
  archive catches up.
- `GET /enso` and `GET /outlook`: the El Niño index (NOAA CPC) and three-month outlooks.
- `GET /drought/history`: the county drought timeline (FCC county lookup, then the US Drought Monitor).
- `GET /tracks/near`: hurricane tracks from IBTrACS.
- `GET /co2`: monthly CO₂ at Mauna Loa (NOAA GML), cached daily.
- The proxy also covers Open-Meteo's marine and flood (river) APIs.
- `POST /feedback`: messages from the About page's feedback form, stored in `weather_feedback`
  (migration 0004). No IP addresses are kept; a day-salted hash limits each sender to 5 an hour, and a
  hidden field catches bots. Read the latest with:

  ```bash
  npx wrangler d1 execute lightmeup-db --remote --command "SELECT created_at, topic, message, contact FROM weather_feedback ORDER BY id DESC LIMIT 50"
  ```

### Set it up

The Worker needs Wrangler 4 (pinned in `worker/package.json`). Run every Worker command from `worker/`.

```bash
cd worker
npm install
npx wrangler login
npx wrangler d1 list            # lightmeup-db's ID goes in database_id in wrangler.toml
npm run migrate
npm run deploy
npx wrangler secret put ANTHROPIC_API_KEY     # optional: AI readings
npx wrangler secret put FIRMS_MAP_KEY         # optional: free key from NASA FIRMS
npm run deploy                                # again, after adding secrets
```

Then set `VITE_API_BASE` (the Worker's URL) in `.env.local`.

AI readings are rate limited to 20 per visitor per minute by the `READING_LIMITER` binding in
`wrangler.toml`.

### Publish the site

The site is live at **https://weatherwitch.app** (and www), and the API at **https://api.weatherwitch.app**.
Both domains are set in config, and Cloudflare creates their DNS records and certificates on deploy.

```bash
npm run deploy          # from the top-level folder: builds, then publishes the site
cd worker && npm run deploy   # publishes the API Worker
```

`.env.local` must contain `VITE_API_BASE=https://api.weatherwitch.app` before building, because its
values are built into the site. The site's config is `wrangler.site.toml`; the API's is
`worker/wrangler.toml`.

The site runs a small Worker (`site/worker.js`) in front of the built files. For a shared link to a
place it writes the page title, description and Open Graph tags, so link previews in Slack, iMessage
and social apps name the place. Only `/` goes through it; every other file is served directly. To try
it locally: `npm run build`, then `worker/node_modules/.bin/wrangler dev --config wrangler.site.toml`.
The app icons and the preview image (`public/og-image.png`) are rendered from `public/icon.svg` by
`node scripts/make-icons.mjs`.

### Load NOAA storm history

```bash
cd worker
node scripts/import-storm-events.mjs 2000 2025
npx wrangler d1 execute lightmeup-db --remote --file=storm-events-2000.sql   # repeat per year
```

Each year keeps only significant episodes (any deaths, 5+ injuries, or $1M+ damage), usually a few
thousand rows. On Cloudflare's free plan, D1 allows 100,000 rows written per day, so load a few years per
day.

### Load hurricane tracks

```bash
cd worker
node scripts/import-hurricane-tracks.mjs NA EP --since 1950
# then run each storm-tracks-*.sql file it writes:
npx wrangler d1 execute lightmeup-db --remote --file=storm-tracks-NA-1.sql
```

Add WP, NI, SI, SP or SA for other ocean basins. If NOAA publishes a newer IBTrACS release, set
`IBTRACS_VERSION` (currently `v04r01`).

The track record starts empty and fills in from about a week after deployment.

### Common Court integration

```js
const res = await fetch(`https://YOUR-WORKER/conditions?lat=${court.lat}&lon=${court.lon}`);
const { verdict, reasons, temperatureF, rainChanceNext3h, aqi } = await res.json();
// verdict: 'good' | 'fair' | 'poor'; reasons explain anything below 'good'
```

`commoncourt.app` is already in `ALLOWED_ORIGINS`. Responses are cached for 10 minutes per location. Common
Court doesn't call this yet; add it there when ready.

## Not built yet

- **Background push notifications.** Notifications currently work while the app is open or installed.
  Alerts with the app closed need Web Push: a VAPID key pair, a `push_subscriptions` table, a Worker
  cron that checks alerts every few minutes, and Web Push message encryption. That deserves its own
  focused pass.
- **WebGL wind.** The wind layer now draws one path per color band instead of one per particle, which
  is fast enough for desktop and recent phones. Moving it to WebGL is the next step if it stutters.

## Notes on the data

- Fire danger here is a weather-and-dryness guide, not an official rating, and the UI says so. Active
  incidents come from the interagency WFIGS feed (US); the arrows show where the wind pushes, not where
  the fire edge will be.
- Ensemble requests are heavy, so the Worker caches them for 3 hours. Without the Worker, each visit
  downloads them directly.
- Ranks, records and analogs come from the reanalysis grid, which is consistent back to 1940 but smooths
  station extremes. The UI says so wherever it matters.
- Analog days are a second opinion, not a forecast. The ENSO composites use December–February index
  values, a simplification of NOAA's official definition.
- Hurricane tracks that cross the date line can be missed by the bounding-box search. This is rare near
  the US.

## Before launching publicly

- Open-Meteo's free API is non-commercial. Ads or subscriptions need their commercial plan
  (set `OPEN_METEO_API_KEY`).
- Without the Worker, every visitor calls Open-Meteo directly. The 85-year climate record and map grids
  are heavy requests, so deploy the Worker before real traffic.
- RainViewer radar and Esri base maps are free to use; check both terms before a commercial launch.
- Verify `src/data/laEvents.js` entries and add sources.
- The signal thresholds are sensible starting points, not official criteria. The UI says so, and
  official NWS alerts always take precedence.
h