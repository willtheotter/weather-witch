// Statistics over the daily record since 1940 (°C and mm as stored).

import { addDays, isoDate } from '../utils/format.js';
import { cToUser, kmhToUser, mmToUser } from './units.js';

const CUMULATIVE_DAYS = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334];
const isNum = (n) => typeof n === 'number' && !Number.isNaN(n);

/** 0–364 for a "MM-DD" string; Feb 29 shares Feb 28's slot. */
export function dayOfYear(monthDay) {
  const [m, d] = monthDay.split('-').map(Number);
  return CUMULATIVE_DAYS[m - 1] + (m === 2 ? Math.min(d, 28) : d) - 1;
}

export function parseRecord(data) {
  const d = data?.daily;
  if (!d) return null;
  return {
    dates: d.time,
    tmax: d.temperature_2m_max,
    tmin: d.temperature_2m_min,
    precip: d.precipitation_sum,
    gust: d.wind_gusts_10m_max ?? d.time.map(() => null),
    dir: d.wind_direction_10m_dominant ?? d.time.map(() => null),
    // Where the record came from (station or model grid), for the credit line.
    source: data.source ? { source: data.source, station: data.station, cell: data.cell, coverage: data.coverage } : null,
  };
}

/** Converts a stored record to the display units. */
export function recordInUnits(record, units) {
  if (!record || units === 'metric') return record;
  return {
    dates: record.dates,
    tmax: record.tmax.map((v) => cToUser(v, units)),
    tmin: record.tmin.map((v) => cToUser(v, units)),
    precip: record.precip.map((v) => mmToUser(v, units)),
    gust: record.gust.map((v) => kmhToUser(v, units)),
    dir: record.dir,
    source: record.source,
  };
}

export function percentileRank(values, x) {
  if (!values.length) return null;
  let below = 0;
  let equal = 0;
  for (const v of values) {
    if (v < x) below += 1;
    else if (v === x) equal += 1;
  }
  return ((below + equal / 2) / values.length) * 100;
}

/** Values of `field` within ±halfWidth days of monthDay, across every year. */
export function seasonalWindow(record, field, monthDay, halfWidth = 3) {
  const target = dayOfYear(monthDay);
  const out = [];
  record.dates.forEach((date, i) => {
    const v = record[field][i];
    if (!isNum(v)) return;
    const diff = Math.abs(dayOfYear(date.slice(5, 10)) - target);
    if (Math.min(diff, 365 - diff) <= halfWidth) out.push(v);
  });
  return out;
}

/** Record high, record low and wettest day for one calendar date. */
export function dateRecords(record, monthDay) {
  let hottest = null;
  let coldest = null;
  let wettest = null;
  let years = 0;
  record.dates.forEach((date, i) => {
    if (date.slice(5, 10) !== monthDay) return;
    years += 1;
    const year = Number(date.slice(0, 4));
    if (isNum(record.tmax[i]) && (!hottest || record.tmax[i] > hottest.value)) hottest = { value: record.tmax[i], year };
    if (isNum(record.tmin[i]) && (!coldest || record.tmin[i] < coldest.value)) coldest = { value: record.tmin[i], year };
    if (isNum(record.precip[i]) && (!wettest || record.precip[i] > wettest.value)) wettest = { value: record.precip[i], year };
  });
  return { hottest, coldest, wettest, years };
}

/** Every year's high and low on one calendar date, oldest first. */
export function dateHistory(record, monthDay) {
  const out = [];
  record.dates.forEach((date, i) => {
    if (date.slice(5, 10) !== monthDay) return;
    const high = isNum(record.tmax[i]) ? record.tmax[i] : null;
    const low = isNum(record.tmin[i]) ? record.tmin[i] : null;
    if (high !== null || low !== null) out.push({ year: Number(date.slice(0, 4)), high, low });
  });
  return out;
}

/**
 * The normal high and low for a calendar date: the 1991–2020 mean over a
 * week centered on it (±3 days), which smooths out single-day noise the
 * way published daily normals do. Null without enough years.
 */
export function dateNormal(record, monthDay, { from = 1991, to = 2020, halfWidth = 3 } = {}) {
  const target = dayOfYear(monthDay);
  let hi = 0;
  let nHi = 0;
  let lo = 0;
  let nLo = 0;
  const years = new Set();
  record.dates.forEach((date, i) => {
    const year = Number(date.slice(0, 4));
    if (year < from || year > to) return;
    const diff = Math.abs(dayOfYear(date.slice(5, 10)) - target);
    if (Math.min(diff, 365 - diff) > halfWidth) return;
    years.add(year);
    if (isNum(record.tmax[i])) {
      hi += record.tmax[i];
      nHi += 1;
    }
    if (isNum(record.tmin[i])) {
      lo += record.tmin[i];
      nLo += 1;
    }
  });
  if (years.size < 20 || !nHi || !nLo) return null;
  return { high: hi / nHi, low: lo / nLo, years: years.size };
}

/** Where a forecast high sits among this time of year's highs since 1940. */
export function todayInContext(record, monthDay, forecastHigh) {
  if (!record || !isNum(forecastHigh)) return null;
  const highs = seasonalWindow(record, 'tmax', monthDay);
  if (highs.length < 100) return null;
  return {
    percentile: percentileRank(highs, forecastHigh),
    // The first year with data (a station record starts with empty years back to 1940).
    firstYear: Number((record.dates.find((d, i) => isNum(record.tmax[i])) ?? record.dates[0]).slice(0, 4)),
    records: dateRecords(record, monthDay),
  };
}

/** Mean daily high per complete year, plus a trailing 10-year average. */
export function annualHighs(record) {
  const byYear = new Map();
  record.dates.forEach((date, i) => {
    if (!isNum(record.tmax[i])) return;
    const year = Number(date.slice(0, 4));
    const entry = byYear.get(year) ?? { sum: 0, count: 0 };
    entry.sum += record.tmax[i];
    entry.count += 1;
    byYear.set(year, entry);
  });
  const years = [...byYear.entries()]
    .filter(([, e]) => e.count >= 360)
    .map(([year, e]) => ({ year, mean: e.sum / e.count }))
    .sort((a, b) => a.year - b.year);
  return years.map((y, idx) => {
    const window = years.slice(Math.max(0, idx - 9), idx + 1);
    return { ...y, trend: window.length === 10 ? window.reduce((s, w) => s + w.mean, 0) / 10 : null };
  });
}

/** Linear warming rate in degrees per decade (least squares). */
export function decadeTrend(series) {
  if (series.length < 20) return null;
  const n = series.length;
  const mx = series.reduce((s, p) => s + p.year, 0) / n;
  const my = series.reduce((s, p) => s + p.mean, 0) / n;
  let num = 0;
  let den = 0;
  for (const p of series) {
    num += (p.year - mx) * (p.mean - my);
    den += (p.year - mx) ** 2;
  }
  return (num / den) * 10;
}

const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/**
 * When the rain year starts here (0 = January … 9 = October):
 * October in dry-summer climates (the western US water year, the Mediterranean),
 * July in the Southern Hemisphere, January everywhere else.
 */
export function seasonStartFor(place) {
  const { latitude: lat, longitude: lon } = place;
  if (lat < 0) return 6;
  if (lat >= 25 && lat <= 50 && lon >= -125 && lon <= -100) return 9;
  if (lat >= 30 && lat <= 46 && lon >= -10 && lon <= 40) return 9;
  return 0;
}

export function seasonInfo(startMonth) {
  const start = MONTH_NAMES[startMonth];
  const end = MONTH_NAMES[(startMonth + 11) % 12];
  return {
    start,
    end,
    calendar: startMonth === 0,
    note:
      startMonth === 9
        ? 'The season runs October 1 to September 30, the water year used where most rain falls in winter.'
        : startMonth === 6
          ? 'The season runs July 1 to June 30, so a Southern Hemisphere winter stays in one season.'
          : 'The season follows the calendar year here, since rain comes through much of the year.',
  };
}

/**
 * Rain since the start of the rain year compared with the 1991–2020 average
 * for the same point in the season. Inputs in mm. startMonth: see seasonStartFor.
 */
export function rainSeason(record, recent, today = new Date(), startMonth = 9) {
  const startYear = today.getMonth() >= startMonth ? today.getFullYear() : today.getFullYear() - 1;
  const byDate = new Map();
  record.dates.forEach((d, i) => byDate.set(d, record.precip[i]));
  recent?.daily?.time?.forEach((d, i) => {
    const v = recent.daily.precipitation_sum[i];
    if (isNum(v)) byDate.set(d, v);
  });

  const todayStr = isoDate(today);
  const actual = [];
  let total = 0;
  for (let d = new Date(startYear, startMonth, 1, 12); isoDate(d) <= todayStr; d = addDays(d, 1)) {
    const v = byDate.get(isoDate(d));
    if (isNum(v)) total += v;
    actual.push({ date: isoDate(d), total });
  }

  const curves = [];
  const mm = String(startMonth + 1).padStart(2, '0');
  for (let y = 1990; y <= 2019; y++) {
    if (!byDate.has(`${y}-${mm}-01`)) continue;
    let sum = 0;
    const curve = [];
    for (let k = 0, d = new Date(y, startMonth, 1, 12); k < 365; k++, d = addDays(d, 1)) {
      const v = byDate.get(isoDate(d));
      if (isNum(v)) sum += v;
      curve.push(sum);
    }
    curves.push(curve);
  }
  if (!curves.length) return null;
  const normal = Array.from({ length: 365 }, (_, k) => curves.reduce((s, c) => s + c[k], 0) / curves.length);
  const index = Math.min(actual.length - 1, 364);
  const normalToDate = normal[index];
  return {
    startYear,
    startMonth,
    actual,
    normal,
    toDate: total,
    normalToDate,
    normalTotal: normal[364],
    percentOfNormal: normalToDate > 0.5 ? (total / normalToDate) * 100 : null,
  };
}

/** Water-year rain totals (mm) by the October year that starts them. */
export function waterYearTotals(record) {
  const totals = new Map();
  const counts = new Map();
  record.dates.forEach((date, i) => {
    const y = Number(date.slice(0, 4));
    const m = Number(date.slice(5, 7));
    const wy = m >= 10 ? y : y - 1;
    if (isNum(record.precip[i])) totals.set(wy, (totals.get(wy) ?? 0) + record.precip[i]);
    counts.set(wy, (counts.get(wy) ?? 0) + 1);
  });
  return [...totals.entries()]
    .filter(([wy]) => counts.get(wy) >= 360)
    .map(([startYear, total]) => ({ startYear, total }))
    .sort((a, b) => a.startYear - b.startYear);
}

export const ensoPhase = (anomaly) => (anomaly >= 0.5 ? 'El Niño' : anomaly <= -0.5 ? 'La Niña' : 'Neutral');

/**
 * Rain-season totals grouped by the winter's ENSO phase (Oceanic Niño Index
 * for December–February). Single-season ONI is a simplification of NOAA's
 * five-overlapping-season definition, good enough for composites.
 */
export function ensoComposites(record, seasons) {
  const djf = new Map(seasons.filter((s) => s.season === 'DJF').map((s) => [s.year, s.anomaly]));
  const years = waterYearTotals(record).filter((w) => djf.has(w.startYear + 1));
  if (years.length < 15) return null;
  const sorted = years.map((y) => y.total).sort((a, b) => a - b);
  const median = sorted[Math.floor(sorted.length / 2)];
  const mean = sorted.reduce((s, v) => s + v, 0) / sorted.length;
  const phases = {};
  for (const y of years) {
    const phase = ensoPhase(djf.get(y.startYear + 1));
    (phases[phase] ??= []).push(y);
  }
  return {
    mean,
    years: years.length,
    firstYear: years[0].startYear,
    phases: Object.fromEntries(
      Object.entries(phases).map(([phase, list]) => {
        const avg = list.reduce((s, y) => s + y.total, 0) / list.length;
        return [
          phase,
          {
            count: list.length,
            percentOfMean: (avg / mean) * 100,
            belowMedian: list.filter((y) => y.total < median).length,
            wettest: list.reduce((a, b) => (b.total > a.total ? b : a)),
            driest: list.reduce((a, b) => (b.total < a.total ? b : a)),
          },
        ];
      })
    ),
  };
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/**
 * This year month by month against the 1991–2020 normal: average daily high
 * and total rain. Months with no data this year are left out; a month still
 * in progress is marked `partial` (its rain is a total so far).
 */
export function monthlyComparison(record, year) {
  if (!record?.dates?.length) return [];
  const normal = Array.from({ length: 12 }, () => ({ highSum: 0, highN: 0, rain: new Map() }));
  const now = Array.from({ length: 12 }, () => ({ highSum: 0, highN: 0, rain: 0, days: 0 }));
  const y = String(year);

  record.dates.forEach((date, i) => {
    const yr = Number(date.slice(0, 4));
    const m = Number(date.slice(5, 7)) - 1;
    const high = record.tmax[i];
    const rain = record.precip[i];
    if (yr >= 1991 && yr <= 2020) {
      if (isNum(high)) {
        normal[m].highSum += high;
        normal[m].highN += 1;
      }
      if (isNum(rain)) normal[m].rain.set(yr, (normal[m].rain.get(yr) ?? 0) + rain);
    } else if (date.startsWith(y)) {
      now[m].days += 1;
      if (isNum(high)) {
        now[m].highSum += high;
        now[m].highN += 1;
      }
      if (isNum(rain)) now[m].rain += rain;
    }
  });

  const out = [];
  for (let m = 0; m < 12; m++) {
    if (!now[m].highN) continue;
    const yearsOfRain = [...normal[m].rain.values()];
    const daysInMonth = new Date(Date.UTC(year, m + 1, 0)).getUTCDate();
    out.push({
      month: MONTHS[m],
      high: now[m].highSum / now[m].highN,
      normalHigh: normal[m].highN ? normal[m].highSum / normal[m].highN : null,
      rain: now[m].rain,
      normalRain: yearsOfRain.length ? yearsOfRain.reduce((a, b) => a + b, 0) / yearsOfRain.length : null,
      partial: now[m].days < daysInMonth,
    });
  }
  return out;
}
