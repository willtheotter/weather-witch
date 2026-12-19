# Night report: overnight batch (2026-12-18)

Branch: `overnight-batch` (from `main` at 89e33b7).

## Status log
- Task 1: `phase-1-5` pushed at main (89e33b7); PR https://github.com/willtheotter/weather-witch/pull/1 opened, not merged.

- Task 3: mock data mode done (b415699). 38 recordings in `mock/recorded/` (3.9 MB), matcher unit-tested; a full tour of Denver in metric made zero live Open-Meteo requests. Checks: lint, types, 450 tests, build, 99.36 kB first page.
- Task 2: preset screenshots retaken in mock mode with Playwright (ccbeabe) → `portfolio/screenshots/presets/{storm,wind,fire,water,temperature}.png`.
- Task 4: shared temperature grids done (aed69ae). Cron `0 */2 * * *` → KV `GRIDS`; route `/grids` and `/grids/temperature?set=…`; client falls back to live only outside the sets. Unit tests (Worker and client) plus an e2e test showing the Temperature preset over LA makes no lattice request of its own, desktop and mobile. KV namespaces created from the CLI: `weather-witch-grids` (99f0bd85…) and `weather-witch-grids-preview` (6955aea3…).
- Task 5: monitoring done (26a00c2). `/api/health` live on the preview API; budget warning logged once a day past 80%; dev banner (e2e-tested); Web Analytics behind `VITE_CF_ANALYTICS_TOKEN`.
- Task 6: Playwright e2e done (1ee679c, lint fix after it). `npm run test:e2e`: 29 passed, 3 skipped by design (desktop-only/phone-only cases), desktop 1280×860 and Pixel 7.
- Task 7: PWA and offline done (542c38c). Service worker v5 keeps the last forecast per region (up to 20) and serves API answers from cache only while fresh; Now and Future show "You're offline — showing the forecast from …"; install card after the browser offers it (dismissed for 30 days). Offline e2e on a mock-mode production build: 2/2.
- Task 8: push alerts done (305c996). Alerts cron every 5 minutes; titles like "Red Flag Warning for Los Angeles until 8 PM"; sent once per alert per device; quiet hours (More → About → Alerts on this device) hold all but Extreme alerts. Mock Red Flag Warning test in `worker/src/alertWatch.test.js`. VAPID keys generated into `worker/.dev.vars` (git-ignored).
- Task 9: Storm replay done (ab7f49b). Past → Storm replay: Palisades & Eaton fires (Jan 2025), February 2024 atmospheric river, Tropical Storm Hilary (Aug 2023). Archived IEM radar, WPC fronts (IEM text archive), FIRMS VIIRS detections, ERA5 charts whose marker follows the map; play/pause and slider (slower and no looping with reduced motion); plain-language story and source credits. Checks: lint, types, 501 tests, Worker 84 tests, build, 99.67 kB first page, replay e2e desktop + mobile. Preview API redeployed; `/fronts/archive` answers from IEM, `/fires/archive` returns 503 until `FIRMS_MAP_KEY` is set on preview.

- Task 10: "Best time to…" done (c066729). Run/walk, hike, beach, stargazing and laundry; the best window today and tomorrow (tonight and tomorrow night for stargazing) with its reason, or what spoils it ("rain likely", "too humid to dry"). On Now (lazy) and Future (plus the week's best days). Rule-based, 14 unit tests; e2e desktop + mobile.
- Task 11: Witch's Almanac card done (c603768). On Now: moon phase and % lit (computed on the device), sunrise and sunset, morning and evening golden hours, day length and change since yesterday ("9 s shorter than yesterday"). Sun times from a small local sunrise equation, tested against published LA and Sydney times. e2e desktop + mobile.
- Task 12: Compare done (0ba45b0). `/compare?a=…&b=…` (lat,lon[,name] or a name to look up): conditions now, the next 24 hours on one chart, the week; Swap and °F/°C links; a link from "Your places side by side" on Maps. One Open-Meteo request for both places. e2e desktop + mobile, and an old-link check.
- Task 13: Share cards done (9442dc4, 3caead9 service-binding fix). `/og/card.png` in the site Worker renders a 1200×630 PNG per place/page and per compare pair (resvg WebAssembly, the site's own fonts), edge-cached an hour; Now/Future cards show the current temperature. og:image and twitter: tags rewritten per link. Verified live on the preview: https://weather-witch-preview.lightmeupwill.workers.dev/og/card.png?name=Los+Angeles&region=California&tab=now&lat=34.05&lon=-118.24

- Task 14: Spanish done (33063b3). English is the key: `t('Feels like {temp}.')`; the Spanish dictionary (`src/i18n/es.js`, marked NEEDS NATIVE REVIEW) loads only when chosen, before the first render. Switch in the header and on About; the choice is kept on the device (`ww-lang`) and in `?lang=es`, and old links without `lang` stay English. Translated: the shell (header, place bar, tabs, bottom bar, search, footer), Now, the witch's reading rules, the planner, the almanac and the sky headline. NWS alert text is shown as issued (marked `lang="en"` for screen readers), with the note "El texto de la alerta se muestra tal como lo emitió el Servicio Meteorológico Nacional, en inglés." A unit test fails if any `t()` key lacks Spanish or its {slots} differ. Checks: 528 tests, e2e 49 passed, first page 100.49 kB.
- Task 15: drought and pollen rechecked (883410a). The drought chart draws correctly from a real US Drought Monitor history (LA County, 1,407 weeks); only its summary wording was off ("peaked … in Apr 17" → "on Apr 17"). Pollen: the old Paris fixture was from December (all zeros), so I recorded one real spring day (Paris, 8 April 2026: birch 154 grains/m³) as `om-pollen-paris-april.json`, and it showed three display bugs, now fixed: names in lowercase, "1 grains/m³", and "0 grains/m³" for a trace. Unit tests on the real fixture, plus e2e for both cards (desktop + mobile).
- Task 16: case study done (645591d). `portfolio/case-study.md` (problem → audits → API choices and tradeoffs → design system → before/after → Lighthouse → results → next steps) with six before/after screenshots in `portfolio/screenshots/before-after/` (the Dec 16 baseline 8f959ac vs tonight, both from the same recorded data). The APIs & Data export (`npm run portfolio`) now lists Storm replay's archived radar, fronts and fire detections, and `metrics.json` has tonight's measurements.
- Task 17: final pass done. Full suite green: lint, types, 530 unit tests (app, API Worker, site Worker), 53 end-to-end tests (3 skipped by design), build, first page 100.56 kB. Both previews redeployed. The first Lighthouse run found mobile layout shift and a slow LCP, which were fixed (42eaca9, 5e5649e, 3636b54): Maps on mobile went from 72 to 90. `overnight-batch` pushed and PR opened (links below).

## Summary

| Task | Status | Commit(s) | Notes |
|---|---|---|---|
| 1. Back up phase-1-5, PR, branch | Done | (push only) | PR #1 open, not merged |
| 2. Preset screenshots | Done | ccbeabe | Mock data, MOCK badge shown |
| 3. Mock mode | Done | b415699 | Built first; every test run since used it |
| 4. Shared grids | Done | aed69ae | Temperature; wind needs none (GFS) |
| 5. Monitoring | Done | 26a00c2, 6405337 | Analytics token needed (Needs Willis 3) |
| 6. Playwright | Done | 1ee679c, a5091ab | 53 passed, 3 skipped by design |
| 7. PWA | Done | 542c38c | Offline e2e 2/2 |
| 8. Push alerts | Done | 305c996 | Preview VAPID keys (Needs Willis 1) |
| 9. Storm replay | Done | ab7f49b | Fires need FIRMS key on preview |
| 10. Best time to… | Done | c066729 | Rule-based, 14 tests |
| 11. Witch's Almanac | Done | c603768 | |
| 12. /compare | Done | 0ba45b0 | |
| 13. Share cards | Done | 9442dc4, 3caead9 | Service binding to the API Worker |
| 14. Spanish | Done, needs review | 33063b3, 4c2d552, 42eaca9 | Native review (Needs Willis 4) |
| 15. Drought and pollen | Done | 883410a | 3 pollen display bugs fixed |
| 16. Case study | Done | 645591d | Plus the APIs & Data export |
| 17. Final pass | Done | 5e5649e, 3636b54 | Lighthouse fixes; PR open |

## Decisions made on your behalf
- `main` was 13 commits ahead of `origin/main`, not 14; the branch was cut at the current main as asked.
- No full Lighthouse table existed yet, so PR #1 lists the measured numbers from 2026-12-17 and gets the table added once measured in mock mode (task 17).

- Did task 3 before task 2: the screenshot folder (/private/tmp/…/144841975434/scratchpad/presets/) no longer existed, and retaking them needed mock mode.
- Mock recordings were made once from the live APIs in record mode (about 40 requests in total, 16 of them Open-Meteo), then every later run used them. Map tiles (basemap, RainViewer and IEM radar images, GOES clouds) stay live in mock mode: they're free, keyless and not part of any quota.
- The preset screenshots show the yellow MOCK DATA badge. That's deliberate (they're recorded data); retake with `npm run dev:live` if you want them without it.
- The first page was already 99.35 kB on main (the 96.6 kB in metrics.json is from 12-17). Every new feature tonight loads in its own lazy chunk to stay under 101 kB.
- `vite` refuses a second dev server for the same project; Playwright's server uses `--bypass-lock`.
- Shared grids cover temperature only. The Wind & Fronts map draws NOAA's GFS field through `/gfs/wind` (one shared, cached download, no Open-Meteo calls), so there was nothing to precompute for it.
- Grid sets: the lower 48 at 3° (242 points) for zoom 5 and out, Southern California at 1° (63 points) for zoom 6. A larger regional box would have pushed the refresh past its 4,000/day allowance; points just past the SoCal edge are filled from the national grid instead. Close-ups (zoom 7+) and places outside the US still make their own live request.
- KV over R2: neither was bound; KV is free at this volume (about 36 writes a day; visitors read through a 10-minute edge cache).
- The preview API Worker shares production's D1 database (no second database or migrations tonight), so its scheduled handler skips push alerts, tracking and backfills and only refreshes grids, every 6 hours.
- `/api/health` is also served at `/health`. "Last success" times are written to KV at most once an hour per source per isolate, to stay well inside KV's free 1,000 writes a day.
- The budget alert is a `console.warn` from the crons (visible in Workers Logs / `wrangler tail`), once per UTC day, at 8,000 of the free tier's 10,000 daily calls.
- Production's Open-Meteo counter read 5,045 for 2026-12-18 and 4,065 by 06:20 UTC on 12-19, so the 80% alert may well fire on production days. The records backfill (up to 6,000/day) looks like the main spender; see "Needs Willis".

- Push subscriptions stay in D1 (where production subscribers already are) rather than moving to KV; only the new quiet-hours preferences live in KV (`PREFS`). Moving them would have orphaned existing subscribers.
- Quiet hours are a choice of four windows (off, 10 PM–7 AM, 11 PM–6 AM, 9 PM–8 AM) in the device's time zone; Extreme-severity alerts break through. Held alerts are sent when quiet hours end if still active.
- Storm replay events: the 2025 Palisades/Eaton fires, the February 2024 atmospheric river and Hilary. Fire detections need `FIRMS_MAP_KEY` on the Worker; without it the replay says detections are unavailable and everything else works. Radar uses IEM's NEXRAD WMS-T archive directly from the browser (keyless, CORS-open, not a quota service).
- In mock mode the three replay events share one synthetic hourly series (the recordings can't tell events apart by place and date), so the rain charts look like the fire event's; live mode reads the real ERA5 archive.

- The planner on Now and the almanac card load as their own chunks after the page; the first page is 100.12 kB of 101 kB, so every remaining feature tonight is lazy too.
- Golden hour means the sun between the horizon and 6° up. Sunrise and sunset on the card come from Open-Meteo (to match the rest of Now); golden hours and the day-length change come from the card's own math. In mock mode the recorded forecast's time zone can be another city's, so those two can disagree there; live data has one zone per place.
- `/compare` takes `a`/`b` as `lat,lon,name` or a name; names are looked up once and the address is rewritten to coordinates, so a shared link always opens the same two places. Link previews are made only for coordinate links (bots never trigger lookups).
- Share cards: PNG, not SVG (X, Facebook and iMessage don't show SVG previews), drawn with `@resvg/resvg-wasm` (MPL-2.0, ~0.95 MB gzipped in the site Worker; the whole Worker is 1.09 MB gzipped, under the free plan's 3 MB). Fonts are the site's own Fraunces and Inter, converted to TTF by `scripts/og-fonts.mjs` and committed under `site/fonts/`.
- Share-card weather goes through the API Worker (counted, cached) via a service binding `API`; a card costs at most one Open-Meteo call per place per hour.

- Spanish scope: everything a first visit sees (shell, Now, reading, planner, almanac, hero) plus About. Still English: Past, Future details, Maps, Environment, Disasters, Learn, the AQI chip and compass letters; the same `t()` pattern extends to them. Regional Spanish chosen: neutral Latin American (US audience), `es-US` dates.
- NotificationToggle on Now became a lazy chunk to keep the first page under budget once the language code landed (101.40 → 100.47 kB).
- Pollen check used a real April day, recorded once from Open-Meteo (two calls). No source covers pollen outside Europe for free, so LA still says "unavailable", by design.
- Case study is hand-written (`portfolio/case-study.md`); the older generated `weather-witch-case-study.md` is still produced by `npm run portfolio` and left as is.
- Before/after screenshots: before = 8f959ac (the Dec 16 baseline commit), run from a temporary worktree with Playwright answering every data request from the recordings. The baseline's Maps shows "Radar is unavailable" there because it fetched RainViewer's frame list directly; the case study says so.
- Phones: the header's Español button wrapped the masthead onto two rows, so on phones it is hidden and the switch lives in More → About → Language (and `?lang=es`).
- The "Couldn't load …" notice is now a fixed bar at the bottom of the screen instead of a block above the page, so a failing source no longer pushes content down. The install card waits for the first tap, key or scroll.
- Lighthouse was run against the preview (live data) three times per page and device, with the median reported. Production was measured once for comparison: on mobile, Now scored 85–91 and Maps 84–85.

## Needs Willis

1. **Push alert keys on the preview only.** Production already has `VAPID_PUBLIC_KEY` and `VAPID_PRIVATE_KEY`; leave them as they are, since new keys would cut off existing subscribers. For the preview, use the generated pair in `worker/.dev.vars` (git-ignored), pasting each value when prompted:
   ```
   cd worker
   npx wrangler secret put VAPID_PUBLIC_KEY --env preview
   npx wrangler secret put VAPID_PRIVATE_KEY --env preview
   ```
2. **Keys on the preview API** (production already has them): `npx wrangler secret put FIRMS_MAP_KEY --env preview` and `npx wrangler secret put AIRNOW_API_KEY --env preview` in `worker/`. Without them, Storm replay's fire detections and the AQI chip on the preview are unavailable, and that one 501 keeps Lighthouse Best practices at 96.
3. **Cloudflare Web Analytics (optional).** Create a site in the dashboard (Analytics & Logs → Web Analytics), then build with the token: `VITE_CF_ANALYTICS_TOKEN=<token> npm run deploy`. Without it no beacon loads.
4. **Spanish review.** Have a native speaker read `src/i18n/es.js` (about 170 strings, neutral Latin American Spanish) and remove the "NEEDS NATIVE REVIEW" header when done. Most worth checking: the witch's reading lines, the planner's reasons and the almanac.
5. **Records backfill budget.** Production's Open-Meteo counter read 5,045 on 12-18. The backfill may use up to 6,000 a day (`DAILY_BUDGET` in `worker/src/records.js`), and shared grids use about 3,660, so a busy day can reach the 10,000 limit. Consider lowering it to about 4,000 until the backfill finishes.
6. **Production deploy, after merging the PR** (KV namespaces, crons and the service binding are already in the toml files):
   ```
   cd worker && npm run deploy && cd ..
   npm run deploy
   ```
   Deploy the API Worker first: the site Worker's `API` service binding points at `weather-witch-api`.
7. **PR #1 (`phase-1-5`)** and the new PR are both open; neither was merged.

## Links
- Site preview: https://weather-witch-preview.lightmeupwill.workers.dev
- API preview: https://weather-witch-api-preview.lightmeupwill.workers.dev/api/health
- Share card example: https://weather-witch-preview.lightmeupwill.workers.dev/og/card.png?name=Los+Angeles&region=California&tab=now&lat=34.05&lon=-118.24
- Compare example: https://weather-witch-preview.lightmeupwill.workers.dev/compare?a=34.05,-118.24,Los+Angeles&b=40.71,-74.01,New+York
- PR #1 (phase-1-5): https://github.com/willtheotter/weather-witch/pull/1
- PR #2 (overnight-batch): https://github.com/willtheotter/weather-witch/pull/2

## Lighthouse (preview, Los Angeles, median of 3)
| Page | Device | Performance (3 runs) | Accessibility | Best practices | SEO | FCP | LCP | TBT | CLS |
|---|---|---|---|---|---|---|---|---|---|
| Now | mobile | 91 (92/91/91) | 100 | 96 | 100 | 2.2 s | 3.1 s | 60 ms | 0 |
| Now | desktop | 99 (99/99/99) | 100 | 96 | 100 | 0.7 s | 0.8 s | 0 ms | 0.008 |
| Maps | mobile | 90 (90/90/90) | 100 | 96 | 100 | 2.3 s | 3.2 s | 40 ms | 0.014 |
| Maps | desktop | 97 (97/97/98) | 100 | 96 | 100 | 0.7 s | 0.9 s | 0 ms | 0.013 |

## Bundle size
- First page: **100.56 kB** gzipped of the 101 kB budget (`npm run size`). Every feature added tonight loads in its own chunk.
- Biggest lazy chunks (gzip): map 291.6 kB (MapLibre), sky 46.3 kB, GLMapsSection 36.7 kB, Learn 23.7 kB, uPlot 22.0 kB, Past 21.7 kB.
- Site Worker: 1.09 MB gzipped (mostly resvg-wasm for share cards), under the free plan's 3 MB.

## Estimated daily API calls against the free limits
Production, estimated from tonight's code; Open-Meteo counts are "location-calls" as the Worker's budget counts them.

| Provider | What calls it | Estimated per day | Free limit | Headroom |
|---|---|---|---|---|
| Open-Meteo (forecast, archive, air) | Shared grids: 305 points × 12 refreshes | ≈3,660 | 10,000 calls/day (non-commercial) | Tight with the backfill |
| | Records backfill (capped) | up to 6,000 | | Lower to about 4,000 (Needs Willis 5) |
| | Visitors (edge-cached per place) and share cards (≤1 per place per hour) | a few hundred at current traffic (≈1,000 on 12-18 beyond grids) | | |
| | Alert watch AQI: 96 runs × 1 call per 50 subscribed places | ≈96–200 | | |
| | Preview grids (every 6 h, shared counter) | ≈1,220 | | Preview counter read 4,564 at 17:46 UTC |
| NWS api.weather.gov | Alert watch: 288 runs × subscribed/tracked places, plus visitor alerts (1-minute cache) | ≈288 × places + visitors | No published limit (User-Agent required) | Fine |
| AirNow | AQI chip (cached per place) and alert watch every 15 min | ≈96 × places + visitors | 500 requests/hour per key | Fine under ~5 places a minute |
| NASA FIRMS | Fire layer and replay (15-minute cache) | ≤ 96 per area + replays | 5,000 per 10 minutes | Ample |
| NOAA GFS on AWS | Wind field (30-minute shared cache) | ≈48 | Open data, no limit | Ample |
| RainViewer | Browser tiles outside the US | per visitor, ≤80/minute by design | 100/minute per IP | Per reader, not shared |
| IEM (radar, fronts archive) | Browser tiles and Worker (cached) | per visitor | No published limit | Fine |
| Cloudflare Workers | All Worker requests | well under 100,000 | 100,000 requests/day | Ample |
| Workers KV | Grid writes (≈12–16) and health "last success" (≤ ~24 per source) | ≤ ~400 writes | 1,000 writes/day, 100,000 reads | OK |
