-- Weather Witch tables in the shared lightmeup-db database.

CREATE TABLE IF NOT EXISTS weather_saved_places (
  user_id      TEXT    NOT NULL,
  place_key    TEXT    NOT NULL,
  name         TEXT    NOT NULL,
  admin1       TEXT,
  country      TEXT,
  country_code TEXT,
  latitude     REAL    NOT NULL,
  longitude    REAL    NOT NULL,
  position     INTEGER NOT NULL DEFAULT 0,
  created_at   TEXT    NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (user_id, place_key)
);

-- One row per NOAA Storm Events "episode" (a storm system), aggregated
-- from its individual event reports by scripts/import-storm-events.mjs.
CREATE TABLE IF NOT EXISTS weather_storm_events (
  episode_id    INTEGER PRIMARY KEY,
  begin_date    TEXT    NOT NULL,
  end_date      TEXT    NOT NULL,
  begin_md      TEXT    NOT NULL,
  end_md        TEXT    NOT NULL,
  state         TEXT,
  location_name TEXT,
  event_types   TEXT    NOT NULL,
  title         TEXT    NOT NULL,
  deaths        INTEGER NOT NULL DEFAULT 0,
  injuries      INTEGER NOT NULL DEFAULT 0,
  damage_usd    REAL    NOT NULL DEFAULT 0,
  impact        REAL    NOT NULL DEFAULT 0,
  latitude      REAL,
  longitude     REAL,
  narrative     TEXT
);

CREATE INDEX IF NOT EXISTS idx_weather_storm_lat ON weather_storm_events (latitude, longitude);
CREATE INDEX IF NOT EXISTS idx_weather_storm_md ON weather_storm_events (begin_md, end_md);
