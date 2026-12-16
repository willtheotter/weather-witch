// Today's daylight and UV, shaped for the Conditions ledger on Present.

const minutesOf = (iso) => Number(iso.slice(11, 13)) * 60 + Number(iso.slice(14, 16));

/**
 * Sunrise, sunset and day length for today, and how far the sun is through
 * its arc right now (0 at sunrise, 1 at sunset, null when it's down).
 * Times are the place's local ISO strings, as Open-Meteo returns them.
 */
export function daylight(forecast) {
  const sunrise = forecast?.daily?.sunrise?.[0];
  const sunset = forecast?.daily?.sunset?.[0];
  const now = forecast?.current?.time;
  if (!sunrise || !sunset) return null;
  const rise = minutesOf(sunrise);
  const set = minutesOf(sunset);
  const length = set - rise;
  if (!(length > 0)) return null; // polar day or night: no arc to draw
  let progress = null;
  if (now && now.slice(0, 10) === sunrise.slice(0, 10)) {
    const t = minutesOf(now);
    if (t >= rise && t <= set) progress = (t - rise) / length;
  }
  return { sunrise, sunset, minutes: length, progress };
}

/** "9 h 27 min" */
export function dayLengthLabel(minutes) {
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  return m ? `${h} h ${m} min` : `${h} h`;
}

// WHO UV index categories.
const UV_LEVELS = [
  { below: 3, label: 'Low', tone: 'low' },
  { below: 6, label: 'Moderate', tone: 'moderate' },
  { below: 8, label: 'High', tone: 'high' },
  { below: 11, label: 'Very high', tone: 'very-high' },
  { below: Infinity, label: 'Extreme', tone: 'extreme' },
];

export function uvLevel(uv) {
  if (!Number.isFinite(uv)) return null;
  return UV_LEVELS.find((l) => Math.round(uv) < l.below);
}
