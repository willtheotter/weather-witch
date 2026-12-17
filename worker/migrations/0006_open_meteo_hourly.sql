-- Weighted Open-Meteo calls per UTC hour, from the X-RateLimit-Cost header of
-- every uncached proxy request. Together with weather_om_budget (per day,
-- which the proxy now also adds to) this lets the proxy refuse costly map
-- grids before visitors' own forecasts run into the free tier's limits
-- (10,000 a day, 5,000 an hour, 600 a minute, shared by every visitor).
CREATE TABLE IF NOT EXISTS weather_om_hourly (
  hour  TEXT PRIMARY KEY,           -- "2026-12-17T14"
  used  REAL NOT NULL DEFAULT 0
);
