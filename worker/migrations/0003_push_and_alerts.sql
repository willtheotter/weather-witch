-- Push notifications and alert history.

-- One row per browser/device that turned on notifications.
CREATE TABLE IF NOT EXISTS weather_push_subscriptions (
  id          TEXT    PRIMARY KEY,          -- short hash of the endpoint
  endpoint    TEXT    NOT NULL UNIQUE,
  places      TEXT    NOT NULL DEFAULT '[]', -- JSON [{ name, latitude, longitude }]
  created_at  TEXT    NOT NULL DEFAULT (datetime('now')),
  last_ok     TEXT,
  failures    INTEGER NOT NULL DEFAULT 0
);

-- Messages waiting for a device's service worker to pick up after a push.
CREATE TABLE IF NOT EXISTS weather_push_queue (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  subscription_id TEXT    NOT NULL,
  title           TEXT    NOT NULL,
  body            TEXT    NOT NULL,
  tag             TEXT,
  url             TEXT,
  created_at      TEXT    NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_weather_push_queue_sub ON weather_push_queue (subscription_id);

-- What each device has already been told, so nothing repeats.
CREATE TABLE IF NOT EXISTS weather_push_sent (
  subscription_id TEXT NOT NULL,
  notice_id       TEXT NOT NULL,
  sent_at         TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (subscription_id, notice_id)
);

-- Every official alert seen at a tracked or subscribed place.
CREATE TABLE IF NOT EXISTS weather_alert_history (
  location_key TEXT NOT NULL,
  alert_id     TEXT NOT NULL,
  event        TEXT NOT NULL,
  severity     TEXT,
  headline     TEXT,
  onset        TEXT,
  ends         TEXT,
  first_seen   TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (location_key, alert_id)
);
CREATE INDEX IF NOT EXISTS idx_weather_alert_history_seen ON weather_alert_history (location_key, first_seen);
