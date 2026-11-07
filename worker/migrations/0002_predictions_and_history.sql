-- Forecast track record and historical overlays.

-- Places whose forecasts are logged daily. Rows are added when someone views
-- a place's track record; places unviewed for 30 days stop being logged.
CREATE TABLE IF NOT EXISTS weather_tracked_locations (
  location_key   TEXT PRIMARY KEY,
  name           TEXT,
  latitude       REAL NOT NULL,
  longitude      REAL NOT NULL,
  last_requested TEXT NOT NULL
);

-- What we forecast: one row per place, issue date and target date (°C, mm).
CREATE TABLE IF NOT EXISTS weather_forecast_log (
  location_key TEXT    NOT NULL,
  issued_date  TEXT    NOT NULL,
  target_date  TEXT    NOT NULL,
  lead_days    INTEGER NOT NULL,
  high_c       REAL,
  low_c        REAL,
  precip_mm    REAL,
  PRIMARY KEY (location_key, issued_date, target_date)
);
CREATE INDEX IF NOT EXISTS idx_weather_forecast_target ON weather_forecast_log (location_key, target_date);

-- What happened, from the reanalysis archive (°C, mm).
CREATE TABLE IF NOT EXISTS weather_observations (
  location_key TEXT NOT NULL,
  date         TEXT NOT NULL,
  high_c       REAL,
  low_c        REAL,
  precip_mm    REAL,
  PRIMARY KEY (location_key, date)
);

-- Tropical cyclone tracks from IBTrACS, simplified to 6-hourly points.
CREATE TABLE IF NOT EXISTS weather_storm_tracks (
  sid          TEXT PRIMARY KEY,
  name         TEXT,
  season       INTEGER NOT NULL,
  basin        TEXT,
  max_wind_kt  REAL,
  min_pressure REAL,
  min_lat      REAL NOT NULL,
  max_lat      REAL NOT NULL,
  min_lon      REAL NOT NULL,
  max_lon      REAL NOT NULL,
  track        TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_weather_tracks_box ON weather_storm_tracks (min_lat, max_lat, min_lon, max_lon);

-- Always track the Los Angeles microclimate zones.
INSERT OR IGNORE INTO weather_tracked_locations (location_key, name, latitude, longitude, last_requested) VALUES
  ('34.05,-118.24', 'Downtown LA', 34.0522, -118.2437, '2100-01-01'),
  ('34.02,-118.49', 'Santa Monica', 34.0195, -118.4912, '2100-01-01'),
  ('34.17,-118.61', 'Woodland Hills', 34.1683, -118.6059, '2100-01-01'),
  ('33.98,-117.38', 'Riverside', 33.9806, -117.3755, '2100-01-01'),
  ('34.24,-116.91', 'Big Bear Lake', 34.2439, -116.9114, '2100-01-01'),
  ('33.83,-116.55', 'Palm Springs', 33.8303, -116.5453, '2100-01-01');
