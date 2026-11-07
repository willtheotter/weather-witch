// Wildfire predictions: daily fire weather, fuel dryness, an unofficial
// fire danger outlook, spread direction at active fires, and burn history.
// None of this replaces official warnings or evacuation orders.

import { fireRating, fosbergIndex } from './fireWeather.js';
import { toF, toMph } from './units.js';
import { addDays, isoDate } from '../utils/format.js';
import { firstCoordinate, haversineKm } from './geo.js';

const isNum = (n) => typeof n === 'number' && !Number.isNaN(n);
export const DANGER_LEVELS = ['Low', 'Moderate', 'High', 'Very high', 'Extreme'];

export function levelFromIndex(index) {
  if (index >= 65) return 4;
  if (index >= 50) return 3;
  if (index >= 35) return 2;
  if (index >= 20) return 1;
  return 0;
}

/** Peak Fosberg index per day with the conditions behind it (user units in, mph/°F thresholds). */
export function dailyFireIndex(forecast, units, days = 7) {
  const h = forecast.hourly;
  const dates = forecast.daily.time.slice(0, days);
  return dates.map((date) => {
    let peak = { index: -1 };
    let minRh = 100;
    let maxGust = 0;
    h.time.forEach((t, i) => {
      if (!t.startsWith(date)) return;
      const rh = h.relative_humidity_2m[i];
      const index = fosbergIndex(toF(h.temperature_2m[i], units), rh, toMph(h.wind_speed_10m[i], units));
      if (index > peak.index) peak = { index, time: t };
      if (isNum(rh)) minRh = Math.min(minRh, rh);
      if (isNum(h.wind_gusts_10m[i])) maxGust = Math.max(maxGust, h.wind_gusts_10m[i]);
    });
    return { date, index: Math.max(0, peak.index), peakTime: peak.time, minRh, maxGust };
  });
}

/** Daily rain (mm) from the long record, overlaid with recent days. */
export function mergedPrecip(record, recent) {
  const byDate = new Map();
  record?.dates.forEach((d, i) => byDate.set(d, record.precip[i]));
  recent?.daily?.time?.forEach((d, i) => {
    const v = recent.daily.precipitation_sum[i];
    if (isNum(v)) byDate.set(d, v);
  });
  return byDate;
}

/**
 * How dry the fuels are likely to be: days since 2.5 mm (0.1 in) of rain,
 * and the last 30 days of rain against the 1991–2020 average for the same
 * 30 days. Inputs in mm.
 */
export function fuelStatus(record, recent, today = new Date()) {
  if (!record) return null;
  const rain = mergedPrecip(record, recent);
  let daysSinceRain = null;
  let lastRainDate = null;
  for (let k = 0; k < 3650; k++) {
    const date = isoDate(addDays(today, -k));
    if ((rain.get(date) ?? 0) >= 2.5) {
      daysSinceRain = k;
      lastRainDate = date;
      break;
    }
  }
  const windowSum = (end) => {
    let sum = 0;
    for (let k = 0; k < 30; k++) sum += rain.get(isoDate(addDays(end, -k))) ?? 0;
    return sum;
  };
  const last30 = windowSum(today);
  const rain3 = [0, 1, 2].reduce((s, k) => s + (rain.get(isoDate(addDays(today, -k))) ?? 0), 0);
  const normals = [];
  for (let y = 1991; y <= 2020; y++) {
    const end = new Date(y, today.getMonth(), Math.min(today.getDate(), 28), 12);
    if (rain.has(isoDate(end))) normals.push(windowSum(end));
  }
  const normal30 = normals.length ? normals.reduce((s, v) => s + v, 0) / normals.length : null;
  return {
    daysSinceRain,
    lastRainDate,
    last30,
    rain3,
    normal30,
    percent30: normal30 && normal30 > 2 ? (last30 / normal30) * 100 : null,
  };
}

/**
 * Unofficial daily fire danger: the weather index, nudged up when fuels have
 * had no rain for two months and down after a recent soaking. A red flag
 * warning lifts today and tomorrow to at least "Very high".
 */
export function fireDangerOutlook(days, fuel, { redFlag = false, gustUnit = 'mph', units = 'imperial' } = {}) {
  return days.map((d, i) => {
    let level = levelFromIndex(d.index);
    const reasons = [];
    if (fuel?.daysSinceRain !== null && fuel?.daysSinceRain !== undefined) {
      if (fuel.daysSinceRain >= 60) {
        level += 1;
        reasons.push(`no meaningful rain in ${fuel.daysSinceRain} days`);
      } else if (fuel.rain3 >= 10 && i <= 2) {
        level -= 1;
        reasons.push('recent soaking rain');
      }
    }
    if (d.minRh <= 15) reasons.push(`humidity down to ${Math.round(d.minRh)}%`);
    if (toMph(d.maxGust, units) >= 35) reasons.push(`gusts to ${Math.round(d.maxGust)} ${gustUnit}`);
    if (redFlag && i <= 1) {
      level = Math.max(level, 3);
      reasons.unshift('Red Flag Warning in effect');
    }
    level = Math.max(0, Math.min(4, level));
    return { ...d, level, label: DANGER_LEVELS[level], rating: fireRating(d.index).label, reasons };
  });
}

/** Wind-driven spread outlook at one fire from its next 24 hours of weather. */
export function spreadOutlook(row, units) {
  const h = row?.hourly;
  if (!h?.time?.length) return null;
  const first = Math.min(12, h.time.length);
  let u = 0;
  let v = 0;
  let speedSum = 0;
  for (let i = 0; i < first; i++) {
    const s = h.wind_speed_10m[i] ?? 0;
    const rad = ((h.wind_direction_10m[i] ?? 0) * Math.PI) / 180;
    u += s * Math.sin(rad);
    v += s * Math.cos(rad);
    speedSum += s;
  }
  const from = ((Math.atan2(u, v) * 180) / Math.PI + 360) % 360;
  let index = 0;
  let maxGust = 0;
  let minRh = 100;
  h.time.forEach((_, i) => {
    index = Math.max(index, fosbergIndex(toF(h.temperature_2m[i], units), h.relative_humidity_2m[i], toMph(h.wind_speed_10m[i], units)));
    maxGust = Math.max(maxGust, h.wind_gusts_10m[i] ?? 0);
    minRh = Math.min(minRh, h.relative_humidity_2m[i] ?? 100);
  });
  // A steady wind (vectors agree) pushes a fire one way; shifting winds don't.
  const steadiness = speedSum > 0 ? Math.hypot(u, v) / speedSum : 0;
  return {
    from,
    toward: (from + 180) % 360,
    speed: speedSum / first,
    steady: steadiness >= 0.7,
    maxGust,
    minRh,
    index,
    rating: fireRating(index).label,
  };
}

/** Acres burned per year within radiusKm, from historical perimeters. */
export function acresByYear(features, place, { radiusKm = 150, yearOf, acresOf }) {
  const byYear = new Map();
  for (const f of features ?? []) {
    const c = firstCoordinate(f.geometry);
    const year = yearOf(f.properties);
    if (!c || !year) continue;
    if (haversineKm(place.latitude, place.longitude, c[0], c[1]) > radiusKm) continue;
    const entry = byYear.get(year) ?? { year, acres: 0, fires: 0 };
    entry.acres += acresOf(f.properties) ?? 0;
    entry.fires += 1;
    byYear.set(year, entry);
  }
  return [...byYear.values()].sort((a, b) => a.year - b.year);
}
