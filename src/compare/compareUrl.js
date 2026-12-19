// /compare?a=…&b=… — two places side by side. Each of a and b is either
// "lat,lon" with an optional name after a second comma
// ("34.0522,-118.2437,Los Angeles") or a place name to look up ("Denver").

/** A place from one parameter: { latitude, longitude, name } or { query }. */
export function parsePlaceParam(value) {
  if (!value) return null;
  const text = value.trim();
  const m = text.match(/^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)(?:\s*,\s*(.+))?$/);
  if (m) {
    const latitude = Number(m[1]);
    const longitude = Number(m[2]);
    if (Math.abs(latitude) > 90 || Math.abs(longitude) > 180) return null;
    return { latitude, longitude, name: m[3]?.trim() || `${latitude.toFixed(2)}, ${longitude.toFixed(2)}` };
  }
  return text.length >= 2 ? { query: text } : null;
}

/** The URL parameter for a place (the inverse of parsePlaceParam). */
export const placeParam = (p) => `${p.latitude.toFixed(4)},${p.longitude.toFixed(4)},${p.name}`;

/** /compare link for two places, keeping units. */
export function compareHref(a, b, units) {
  const p = new URLSearchParams({ a: placeParam(a), b: placeParam(b) });
  if (units) p.set('units', units);
  return `/compare?${p}`;
}

/** Whole numbers for display; null stays null. */
const r = (v) => (Number.isFinite(v) ? Math.round(v) : null);

/**
 * Both places on one clock: the next 24 hours from now (unixtime rows), and
 * the seven days each place's own calendar shows.
 */
/** Epoch ms from Open-Meteo's time: unixtime seconds, or the place's local ISO time. */
export const epochOf = (t, offsetSeconds = 0) => (typeof t === 'number' ? t * 1000 : Date.parse(`${t.length === 10 ? `${t}T00:00` : t}Z`) - offsetSeconds * 1000);

export function compareRows(a, b, now = Date.now()) {
  const hours = [];
  const ha = a?.hourly;
  const hb = b?.hourly;
  if (ha?.time && hb?.time) {
    const ta = ha.time.map((t) => epochOf(t, a.utc_offset_seconds));
    const indexB = new Map(hb.time.map((t, i) => [epochOf(t, b.utc_offset_seconds), i]));
    const start = ta.findIndex((t) => t > now - 3600_000);
    for (let i = Math.max(0, start); i < ta.length && hours.length < 24; i++) {
      const j = indexB.get(ta[i]);
      hours.push({
        t: ta[i],
        a: ha.temperature_2m?.[i] ?? null,
        b: j === undefined ? null : hb.temperature_2m?.[j] ?? null,
        aRain: ha.precipitation_probability?.[i] ?? null,
        bRain: j === undefined ? null : hb.precipitation_probability?.[j] ?? null,
      });
    }
  }
  const days = [];
  for (let i = 0; i < 7; i++) {
    if (!a?.daily?.time?.[i] && !b?.daily?.time?.[i]) break;
    const day = (d) => ({
      // The place's own calendar date, YYYY-MM-DD.
      date: d?.daily?.time?.[i] == null ? null : new Date(epochOf(d.daily.time[i], d.utc_offset_seconds) + (d.utc_offset_seconds ?? 0) * 1000).toISOString().slice(0, 10),
      high: r(d?.daily?.temperature_2m_max?.[i]),
      low: r(d?.daily?.temperature_2m_min?.[i]),
      rain: r(d?.daily?.precipitation_probability_max?.[i]),
      code: d?.daily?.weather_code?.[i] ?? null,
    });
    days.push({ a: day(a), b: day(b) });
  }
  return { hours, days };
}

/** One plain sentence on the biggest difference right now. */
export function headline(nameA, nameB, a, b, tempUnit) {
  const ta = a?.current?.temperature_2m;
  const tb = b?.current?.temperature_2m;
  if (!Number.isFinite(ta) || !Number.isFinite(tb)) return null;
  const gap = Math.round(Math.abs(ta - tb));
  if (gap < 2) return `${nameA} and ${nameB} are about the same temperature right now.`;
  const [warm, cool] = ta > tb ? [nameA, nameB] : [nameB, nameA];
  return `${warm} is ${gap}${tempUnit} warmer than ${cool} right now.`;
}
