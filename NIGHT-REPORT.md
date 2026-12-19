# Night report: overnight batch (2026-12-18)

Branch: `overnight-batch` (from `main` at 89e33b7).

## Status log
- Task 1: `phase-1-5` pushed at main (89e33b7); PR https://github.com/willtheotter/weather-witch/pull/1 opened, not merged.

- Task 3: mock data mode done (b415699). 38 recordings in `mock/recorded/` (3.9 MB), matcher unit-tested; a full tour of Denver in metric made zero live Open-Meteo requests. Checks: lint, types, 450 tests, build, 99.36 kB first page.
- Task 2: preset screenshots retaken in mock mode with Playwright (ccbeabe) → `portfolio/screenshots/presets/{storm,wind,fire,water,temperature}.png`.

## Decisions made on your behalf
- `main` was 13 commits ahead of `origin/main`, not 14; the branch was cut at the current main as asked.
- No full Lighthouse table existed yet, so PR #1 lists the measured numbers from 2026-12-17 and gets the table added once measured in mock mode (task 17).

- Did task 3 before task 2: the screenshot folder (/private/tmp/…/144841975434/scratchpad/presets/) no longer existed, and retaking them needed mock mode.
- Mock recordings were made once from the live APIs in record mode (about 40 requests in total, 16 of them Open-Meteo), then every later run used them. Map tiles (basemap, RainViewer and IEM radar images, GOES clouds) stay live in mock mode: they're free, keyless and not part of any quota.
- The preset screenshots show the yellow MOCK DATA badge. That's deliberate (they're recorded data); retake with `npm run dev:live` if you want them without it.
- The first page was already 99.35 kB on main (the 96.6 kB in metrics.json is from 12-17). Every new feature tonight loads in its own lazy chunk to stay under 101 kB.
- `vite` refuses a second dev server for the same project; Playwright's server uses `--bypass-lock`.

## Needs Willis
