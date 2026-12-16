// Tide predictions from NOAA CO-OPS for the nearest US tide station.
import { getJSON } from './http.js';
import { haversineKm } from '../lib/geo.js';

const STATIONS = 'https://api.tidesandcurrents.noaa.gov/mdapi/prod/webapi/stations.json';
const DATA = 'https://api.tidesandcurrents.noaa.gov/api/prod/datagetter';
const DAY = 24 * 60 * 60 * 1000;

/** The nearest tide-prediction station within maxKm, or null. */
export async function nearestTideStation(place, maxKm = 60) {
  const data = await getJSON(STATIONS, { type: 'tidepredictions' }, { ttl: 30 * DAY, persist: true, timeout: 30000 });
  let best = null;
  for (const s of data?.stations ?? []) {
    const km = haversineKm(place.latitude, place.longitude, Number(s.lat), Number(s.lng));
    if (km <= maxKm && (!best || km < best.km)) best = { id: s.id, name: s.name, state: s.state, km };
  }
  return best;
}

/** High and low tides for the next two days at a station (station local time, feet or meters). */
export async function getTides(stationId, units) {
  const now = new Date();
  const ymd = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`;
  const data = await getJSON(
    DATA,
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
