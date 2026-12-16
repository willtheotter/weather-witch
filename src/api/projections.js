// Climate projections to 2050 (Open-Meteo Climate API: CMIP6 HighResMIP models,
// downscaled and bias-corrected against ERA5). Two models, so the page shows a
// range rather than one model's answer. One large request per place, cached
// for a month on this device.
import { getJSON } from './http.js';
import { fosbergIndex } from '../lib/fireWeather.js';

const CLIMATE = 'https://climate-api.open-meteo.com/v1/climate';
export const PROJECTION_MODELS = [
  { id: 'MRI_AGCM3_2_S', label: 'MRI-AGCM3-2-S', from: 'Japan Meteorological Research Institute, 20 km' },
  { id: 'EC_Earth3P_HR', label: 'EC-Earth3P-HR', from: 'EC-Earth consortium, Europe, 29 km' },
];
export const BASELINE = [1991, 2010];
export const FUTURE = [2031, 2050];
const VARIABLES = ['temperature_2m_max', 'temperature_2m_min', 'precipitation_sum', 'relative_humidity_2m_min', 'wind_speed_10m_max'];

export function getProjection(place) {
  return getJSON(
    CLIMATE,
    {
      latitude: place.latitude.toFixed(2),
      longitude: place.longitude.toFixed(2),
      start_date: `${BASELINE[0]}-01-01`,
      end_date: `${FUTURE[1]}-12-31`,
      models: PROJECTION_MODELS.map((m) => m.id),
      daily: VARIABLES,
    },
    { ttl: 30 * 24 * 60 * 60 * 1000, persist: true, timeout: 90000, retries: 1 }
  );
}

const isNum = (n) => typeof n === 'number' && !Number.isNaN(n);
const cToF = (c) => (c * 9) / 5 + 32;

/** One model's daily series (keys are suffixed with the model id when several are requested). */
function seriesFor(daily, model) {
  const pick = (v) => daily[`${v}_${model}`] ?? daily[v] ?? null;
  return Object.fromEntries(VARIABLES.map((v) => [v, pick(v)]));
}

function periodStats(time, s, from, to) {
  const acc = { years: new Set(), hot: 0, warmNights: 0, frost: 0, rain: 0, fire: 0, tmax: 0, n: 0 };
  time.forEach((date, i) => {
    const y = Number(date.slice(0, 4));
    if (y < from || y > to) return;
    acc.years.add(y);
    const tx = s.temperature_2m_max?.[i];
    const tn = s.temperature_2m_min?.[i];
    if (isNum(tx)) {
      acc.tmax += tx;
      acc.n += 1;
      if (tx >= 32) acc.hot += 1;
    }
    if (isNum(tn)) {
      if (tn >= 20) acc.warmNights += 1;
      if (tn <= 0) acc.frost += 1;
    }
    if (isNum(s.precipitation_sum?.[i])) acc.rain += s.precipitation_sum[i];
    const rh = s.relative_humidity_2m_min?.[i];
    const wind = s.wind_speed_10m_max?.[i];
    if (isNum(tx) && isNum(rh) && isNum(wind) && fosbergIndex(cToF(tx), rh, wind / 1.609) >= 50) acc.fire += 1;
  });
  if (!acc.n) return null;
  const years = acc.years.size;
  return {
    hotDays: acc.hot / years,
    warmNights: acc.warmNights / years,
    frostNights: acc.frost / years,
    rainMm: acc.rain / years,
    fireDays: acc.fire / years,
    meanHighC: acc.tmax / acc.n,
  };
}

/**
 * Per model: yearly averages for 1991–2010 and 2031–2050 (°C, mm), or null
 * where a model has no data here. Always returns an array (possibly empty).
 */
export function summarizeProjection(data) {
  const d = data?.daily;
  if (!d?.time?.length) return [];
  return PROJECTION_MODELS.map((m) => {
    const s = seriesFor(d, m.id);
    const baseline = periodStats(d.time, s, ...BASELINE);
    const future = periodStats(d.time, s, ...FUTURE);
    return baseline && future ? { model: m, baseline, future } : null;
  }).filter(Boolean);
}
