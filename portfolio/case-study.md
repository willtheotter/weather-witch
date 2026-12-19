# Weather Witch: a free-data weather app, audited and rebuilt

*A [Light Me Up Studios](https://lightmeupwill.com/) case study. Live: [weatherwitch.app](https://weatherwitch.app) · [APIs & Data page](https://weatherwitch.app/?tab=data) · standalone export: [apis-and-data.html](apis-and-data.html)*

## The problem

Weather Witch shows the past, present and future of the weather for any place: what happened (records, storms, fires), what is happening now (conditions, alerts, air, radar) and what is coming (hourly and ten-day forecasts, ensemble ranges). It is built only on free public data from government agencies, universities and open projects, and it has no paid services and no accounts.

By mid-December 2026 it worked, but it had grown feature by feature:

- the first page loaded **177 kB** of gzipped JavaScript;
- pages shifted while loading (CLS 0.1–0.2);
- the Maps page ran on Leaflet with Recharts charts, each in a heavy chunk of its own;
- every visitor's map view asked Open-Meteo for its own grid of forecast points, against a free limit of 10,000 calls a day for the whole site;
- several sources had changed their terms in 2026, and nobody had checked them all in one place.

The goal was a fast, accessible, honest app: every number traceable to a source, no "0" shown when the real answer is "no data", and room to grow inside the free tiers.

## Audits

Four audits drove the work, each repeatable from the repository.

1. **Performance and accessibility (Lighthouse).** It found render-blocking fonts, layout shift, missing labels and low-contrast text on the live sky. Fixes: fonts self-hosted with `display=optional`, reserved space for late content (CLS now under 0.02), visible keyboard focus, `prefers-reduced-motion` honoured everywhere, and a 101 kB gzip budget for the first page, checked on every build (`npm run size`).
2. **Bundle.** Recharts and Leaflet together outweighed the app. Charts moved to uPlot (102.6 → 21.2 kB gzipped), each with a table view for screen readers; maps moved to MapLibre GL with OpenFreeMap vector tiles. Every feature added since loads in its own lazy chunk.
3. **APIs and terms.** `scripts/check-apis.mjs` calls every source and tile server and reports status, timing and a sample of what came back. Each source's terms page was read and dated on the APIs & Data page. This audit caught RainViewer's 2026 changes and the NWS User-Agent requirement.
4. **Quota.** Counting real Open-Meteo use on the Worker showed that map grids and the records backfill spent most of the daily allowance (production logged 5,045 calls on December 18). That led to the shared-grid fix below and a daily budget with an alert at 80%.

## API choices and tradeoffs

Twenty-nine sources from 26 organizations sit behind one adapter layer: shared timeouts, retries, a cache lifetime per source and merging of identical requests in flight. Some are called from the browser, and the rest go through a thin Cloudflare Worker that keeps keys secret, sends the User-Agent some services require and caches each answer at the edge for every reader. The full list, with limits and licenses, is in the [APIs & Data export](apis-and-data.html).

Decisions worth calling out:

- **Radar: NEXRAD first, RainViewer as the fallback, with its zoom cap respected.** RainViewer's free API now serves past frames only, at most **100 requests a minute per IP**, and caps tiles at **zoom 7**. In the US the map uses the Iowa Environmental Mesonet's NEXRAD composite (every 5 minutes, full zoom) and HRRR model frames for the next hours. Elsewhere it uses RainViewer within its terms: tiles are requested at zoom 7 and scaled up when the reader zooms closer, rather than faking detail the source doesn't have, and loop frames load within an 80-a-minute budget. Playback waits for the next frame instead of exceeding the limit. Measured on London: the busiest minute was 84 requests on desktop.
- **No Unreal Engine or Pixel Streaming.** A rendered 3D sky and globe was tempting, but Pixel Streaming runs a GPU server per viewer, which is a paid, always-on cost the free-data model can't carry. Its video stream also can't be read by screen readers, doesn't honour reduced motion and is heavy on phones. The 3D the app does need (terrain, tilted maps) comes from MapLibre in the browser. The sky is CSS and canvas, drawn from the real sun and moon positions.
- **Shared forecast grids (the quota fix).** Temperature maps used to make one Open-Meteo request per visitor per view, so cost grew with traffic. Now a Worker cron precomputes two fixed grids every two hours: the lower 48 states at 3° (242 points) and Southern California at 1° (63 points). It stores them in Workers KV, and visitors read them through a 10-minute edge cache. That is a fixed **≈3,660 location-calls a day** whether ten people or ten thousand open the map. Close-ups (zoom 7 and in) and places outside the US still ask live. Wind comes from NOAA's GFS on AWS Open Data (one shared, byte-ranged download, about 157 kB) and makes no Open-Meteo calls at all.
- **"Unavailable" is not zero.** Pollen comes from CAMS, which covers Europe only. Outside it, the card says so instead of showing "0 grains/m³". Drought, AQI and river gauges follow the same rule.
- **Keys stay on the server.** NASA FIRMS and AirNow keys and the VAPID push keys live only as Worker secrets. The browser never holds a key.
- **Archives loaded once.** NOAA storm events since 2011 and hurricane tracks since 1950 are loaded into D1 ahead of time, so the Past pages cost no outside calls.

## Design system

One visual system replaced three ad-hoc ones:

- **Palette.** Midnight navy ground (#0c1430) and moonlight text. The brand purple #5B2C83 is used only for fills, with off-white text on it at 9:1 contrast. A lighter purple tint marks text accents, amber is for watches and advisories, and red only for warnings and hazards. Maps keep the official NWS alert colors. Every text pair passes WCAG AA, including text over the animated live sky, which sits on an 82% navy veil.
- **Type.** Fraunces for headings, Inter for body text, both self-hosted.
- **Structure.** Past, Now and Future stay pinned at the top as the main navigation, with plain-named pages under them and a bottom bar on phones. Every chart has a table and a one-line summary in words.
- **Voice.** Short, plain sentences that say what to do ("Birch pollen is high: allergy sufferers, keep windows shut"), with the "witch's reading" as a single flourish on Now. The interface, the reading rules and the planner are also available in Spanish (`?lang=es`, pending native review). Official NWS alert text is shown exactly as issued, with a note.

## Before and after

Captured with the same recorded data on both sides (mock mode, so no live quota was used): Los Angeles, the evening of December 18.

| | Before (December 16 baseline) | After (overnight-batch) |
|---|---|---|
| Now, desktop | ![Now before, desktop](screenshots/before-after/before-now-desktop.png) | ![Now after, desktop](screenshots/before-after/after-now-desktop.png) |
| Now, phone | ![Now before, phone](screenshots/before-after/before-now-mobile.png) | ![Now after, phone](screenshots/before-after/after-now-mobile.png) |
| Maps, desktop | ![Maps before, desktop](screenshots/before-after/before-maps-desktop.png) | ![Maps after, desktop](screenshots/before-after/after-maps-desktop.png) |

The baseline Maps page shows "Radar is unavailable" here because the capture blocks live data calls and the old page fetched RainViewer's frame list directly. On the live site, radar loaded at the time.

The after-capture also shows what changed:

- **Now:** alerts pinned at the top, a measured AQI chip, and the nav in panels that stay readable on the live sky.
- **Maps:** MapLibre with a legend on the map, presets, a layer panel and a radar timeline that runs from the past hour into HRRR's forecast.

## Lighthouse

| Page | Device | Performance (3 runs) | Accessibility | Best practices | SEO | FCP | LCP | TBT | CLS |
|---|---|---|---|---|---|---|---|---|---|
| Now | mobile | 91 (92/91/91) | 100 | 96 | 100 | 2.2 s | 3.1 s | 60 ms | 0 |
| Now | desktop | 99 (99/99/99) | 100 | 96 | 100 | 0.7 s | 0.8 s | 0 ms | 0.008 |
| Maps | mobile | 90 (90/90/90) | 100 | 96 | 100 | 2.3 s | 3.2 s | 40 ms | 0.014 |
| Maps | desktop | 97 (97/97/98) | 100 | 96 | 100 | 0.7 s | 0.9 s | 0 ms | 0.013 |

Lighthouse 12 on the preview deploy (Los Angeles), median of three runs. Mobile uses Lighthouse's throttled phone profile. Best practices is 96 only because the preview has no AirNow key, so one request answers 501 and logs a console error; production has the key.

The final pass also fixed what this table first showed: Maps on a phone scored 72 with a 9.0 s LCP because the "couldn't load" notice and the install card popped up before the map and counted as the largest paint. The notice now floats at the bottom of the screen and is shorter, and the install card waits for the reader's first tap, so the score went from 72 to 90.

## Results

- **100** Lighthouse accessibility score on Now and Maps, phone and desktop
- **100.56 kB** gzipped JavaScript and CSS for the first page, under a 101 kB budget (177 kB before the audit)
- **102.6 → 21.2 kB** gzipped chart code after replacing Recharts with uPlot, with a table view for every chart
- **≈3,660** Open-Meteo calls a day for shared map grids, the same however many people open the map
- **530 unit + 53 end-to-end tests**, the end-to-end ones on recorded data, so they spend no API quota
- **0** API keys in the browser

## Next steps

- **Native review of the Spanish strings** (`src/i18n/es.js`), then translate the remaining pages (Past, Maps, Environment, Learn) the same way.
- **Mobile performance on Maps.** MapLibre's start-up work (a 292 kB gzipped chunk) is now the main cost on a throttled phone. Options: a static preview image first, with the map loaded on interaction, or moving layer decoding into a worker.
- **Records backfill budget.** Cap it, or move it to off-peak hours, so a busy day can't reach Open-Meteo's daily limit.
- **More shared grids** (precipitation, snow) if traffic grows. Each costs a fixed amount a day, so the budget stays flat as readers grow.
- **A second pollen source outside Europe** once a free one with clear terms exists. Until then the card says pollen is unavailable rather than guessing.
