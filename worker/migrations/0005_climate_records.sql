-- Daily climate records for places outside ACIS coverage, from the
-- Open-Meteo archive (ERA5), stored per 0.25° grid cell and year so each
-- year is fetched once, ever. The newest 30 years are fetched on first
-- visit; older decades are backfilled by the cron while the budget allows.
CREATE TABLE IF NOT EXISTS weather_archive_years (
  cell  TEXT    NOT NULL,           -- "lat,lon" of the cell center, 2 decimals
  year  INTEGER NOT NULL,
  data  TEXT    NOT NULL,           -- JSON: { start, tmax[], tmin[], precip[], gust[], dir[] } in °C, mm, km/h
  PRIMARY KEY (cell, year)
);

CREATE TABLE IF NOT EXISTS weather_archive_cells (
  cell        TEXT PRIMARY KEY,
  first_day   TEXT NOT NULL,        -- earliest day stored
  last_day    TEXT NOT NULL,        -- latest day stored
  busy_until  TEXT,                 -- a fetch for this cell is in progress until this time
  updated_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Weighted Open-Meteo calls spent per UTC day by the records route, so it
-- stays inside the free tier (10,000 calls a day, shared with the forecasts).
CREATE TABLE IF NOT EXISTS weather_om_budget (
  day   TEXT PRIMARY KEY,
  used  REAL NOT NULL DEFAULT 0
);
