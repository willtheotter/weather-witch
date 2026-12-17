-- Feedback sent from the About page. No IP addresses are stored: sender is a
-- hash of the IP and the day, used only to limit how often one sender posts.
CREATE TABLE IF NOT EXISTS weather_feedback (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  topic       TEXT    NOT NULL,
  message     TEXT    NOT NULL,
  contact     TEXT,
  sender      TEXT    NOT NULL,
  created_at  TEXT    NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_weather_feedback_sender ON weather_feedback (sender, created_at);
