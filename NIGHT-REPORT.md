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

## Needs Willis
