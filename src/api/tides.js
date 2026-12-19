// Tide predictions from NOAA CO-OPS for the nearest US tide station.
import { noaaTides, TIDE_DATA, TIDE_STATIONS } from '../data/providers/noaa';
import { haversineKm } from '../lib/geo.js';

const DAY = 24 * 60 * 60 * 1000;

// About 3,500 stations (2 MB): fetched once a month and kept, shared by the
// Environment page and the map.
const allStations = (signal) => noaaTides.get(TIDE_STATIONS, { type: 'tidepredictions' }, { ttl: 30 * DAY, persist: true, timeout: 30000, signal });

/** The nearest tide-prediction station within maxKm, or null. */
export async function nearestTideStation(place, maxKm = 60) {
  const data = await allStations();
  let best = null;
  for (const s of data?.stations ?? []) {
    const km = haversineKm(place.latitude, place.longitude, Number(s.lat), Number(s.lng));
    if (km <= maxKm && (!best || km < best.km)) best = { id: s.id, name: s.name, state: s.state, km };
  }
  return best;
}

/**
 * Tide stations in view. Reference stations (R) have their own harmonic
 * predictions; subordinate ones (S) are offsets from a nearby reference.
 */
export async function getTideStationsInView({ south, west, north, east }, { signal } = {}) {
  const data = await allStations(signal);
  return (data?.stations ?? [])
    .map((s) => ({ id: String(s.id), name: s.name, state: s.state || null, reference: s.type === 'R', lat: Number(s.lat), lon: Number(s.lng) }))
    .filter((s) => s.lat >= south && s.lat <= north && s.lon >= west && s.lon <= east);
}

/** The next high and low tides from now, as UTC times, in feet or meters. */
export async function getNextTides(stationId, units, now = Date.now()) {
  const begin = new Date(now - DAY / 4);
  const ymd = (d) => `${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, '0')}${String(d.getUTCDate()).padStart(2, '0')} ${String(d.getUTCHours()).padStart(2, '0')}:00`;
  const data = await noaaTides.get(
    TIDE_DATA,
    { product: 'predictions', application: 'WeatherWitch', begin_date: ymd(begin), range: 36, datum: 'MLLW', station: stationId, time_zone: 'gmt', units: units === 'metric' ? 'metric' : 'english', interval: 'hilo', format: 'json' },
    { ttl: 6 * 60 * 60 * 1000, retries: 1 }
  );
  return nextTides(data?.predictions ?? [], now);
}

/** "2026-12-18 06:07" in GMT to ms; NaN for anything else (Date.parse is too forgiving). */
const gmt = (s) => {
  const m = /^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2})$/.exec(String(s ?? ''));
  return m ? Date.UTC(+m[1], m[2] - 1, +m[3], +m[4], +m[5]) : Number.NaN;
};

/** Hourly predicted tide for the next 48 hours, as [{ t (ms), height }] in feet or meters. */
export async function getTideCurve(stationId, units, now = Date.now()) {
  const d = new Date(now);
  const ymd = `${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, '0')}${String(d.getUTCDate()).padStart(2, '0')} ${String(d.getUTCHours()).padStart(2, '0')}:00`;
  const data = await noaaTides.get(
    TIDE_DATA,
    { product: 'predictions', application: 'WeatherWitch', begin_date: ymd, range: 48, datum: 'MLLW', station: stationId, time_zone: 'gmt', units: units === 'metric' ? 'metric' : 'english', interval: 'h', format: 'json' },
    { ttl: 6 * 60 * 60 * 1000, retries: 1 }
  );
  return readCurve(data?.predictions ?? []);
}

/** CO-OPS predictions (GMT "YYYY-MM-DD HH:MM") to [{ t, height }]. */
export const readCurve = (predictions) =>
  predictions.map((p) => ({ t: gmt(p.t), height: Number(p.v) })).filter((p) => Number.isFinite(p.t) && Number.isFinite(p.height));

/** From hi/lo predictions in GMT: the tides after `now`, and the last one before it. */
export function nextTides(predictions, now = Date.now()) {
  const tides = predictions
    .map((p) => ({ time: gmt(p.t), height: Number(p.v), high: p.type === 'H' }))
    .filter((t) => Number.isFinite(t.time) && Number.isFinite(t.height));
  const i = tides.findIndex((t) => t.time > now);
  if (i < 0) return { last: tides.at(-1) ?? null, next: [] };
  return { last: tides[i - 1] ?? null, next: tides.slice(i, i + 4) };
}

/** High and low tides for the next two days at a station (station local time, feet or meters). */
export async function getTides(stationId, units) {
  const now = new Date();
  const ymd = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`;
  const data = await noaaTides.get(
    TIDE_DATA,
    {
      product: 'predictions',
      application: 'WeatherWitch',
      begin_date: ymd,
      range: 48,
      datum: 'MLLW',
      station: stationId,
      time_zone: 'lst_ldt',
      units: units === 'metric' ? 'metric' : 'english',
      interval: 'hilo',
      format: 'json',
    },
    { ttl: 6 * 60 * 60 * 1000, retries: 1 }
  );
  return (data?.predictions ?? []).map((p) => ({ time: p.t, height: Number(p.v), high: p.type === 'H' }));
}
