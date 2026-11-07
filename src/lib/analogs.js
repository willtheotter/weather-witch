// Analog days: past days at this place whose setup matched today's, and
// what happened over the following three days. Fixed units (°C, mm, km/h).
import { dayOfYear } from './climate.js';

const isNum = (n) => typeof n === 'number' && !Number.isNaN(n);
const circularDiff = (a, b) => {
  const d = Math.abs(a - b) % 360;
  return d > 180 ? 360 - d : d;
};

function std(values) {
  const v = values.filter(isNum);
  const mean = v.reduce((s, x) => s + x, 0) / v.length;
  return Math.sqrt(v.reduce((s, x) => s + (x - mean) ** 2, 0) / v.length) || 1;
}

/**
 * target: { tmax, tmin, gust, dir, precip } for today (°C, km/h, degrees, mm)
 * Returns { analogs: [...], summary } or null if the record is too short.
 */
export function findAnalogs(record, target, { monthDay, n = 5, windowDays = 30, separationDays = 10, before } = {}) {
  if (!record || !isNum(target.tmax)) return null;
  const centre = dayOfYear(monthDay);
  const last = record.dates.length - 4;
  const candidates = [];
  for (let i = 0; i <= last; i++) {
    if (before && record.dates[i] >= before) break;
    const diff = Math.abs(dayOfYear(record.dates[i].slice(5, 10)) - centre);
    if (Math.min(diff, 365 - diff) > windowDays) continue;
    if (!isNum(record.tmax[i]) || !isNum(record.tmin[i])) continue;
    candidates.push(i);
  }
  if (candidates.length < 200) return null;

  const sd = {
    tmax: std(candidates.map((i) => record.tmax[i])),
    tmin: std(candidates.map((i) => record.tmin[i])),
    gust: std(candidates.map((i) => record.gust?.[i])),
    precip: std(candidates.map((i) => Math.log1p(record.precip[i] ?? 0))),
  };

  const distance = (i) => {
    let d = ((record.tmax[i] - target.tmax) / sd.tmax) ** 2 + ((record.tmin[i] - target.tmin) / sd.tmin) ** 2;
    if (isNum(target.gust) && isNum(record.gust?.[i])) d += ((record.gust[i] - target.gust) / sd.gust) ** 2;
    if (isNum(target.precip) && isNum(record.precip[i])) {
      d += ((Math.log1p(record.precip[i]) - Math.log1p(target.precip)) / sd.precip) ** 2;
    }
    if (isNum(target.dir) && isNum(record.dir?.[i])) d += (circularDiff(record.dir[i], target.dir) / 60) ** 2;
    return d;
  };

  const ranked = candidates.map((i) => ({ i, d: distance(i) })).sort((a, b) => a.d - b.d);
  const picked = [];
  for (const c of ranked) {
    if (picked.every((p) => Math.abs(p.i - c.i) >= separationDays)) picked.push(c);
    if (picked.length === n) break;
  }

  const analogs = picked.map(({ i, d }) => ({
    date: record.dates[i],
    similarity: Math.max(0, Math.round(100 - d * 12)),
    day: { tmax: record.tmax[i], tmin: record.tmin[i], precip: record.precip[i], gust: record.gust?.[i], dir: record.dir?.[i] },
    next: [1, 2, 3].map((k) => ({
      date: record.dates[i + k],
      tmax: record.tmax[i + k],
      tmin: record.tmin[i + k],
      precip: record.precip[i + k],
      gust: record.gust?.[i + k],
    })),
  }));

  const warmer = analogs.filter((a) => a.next[0].tmax > a.day.tmax + 0.5).length;
  const cooler = analogs.filter((a) => a.next[0].tmax < a.day.tmax - 0.5).length;
  const rainy = analogs.filter((a) => a.next.reduce((s, x) => s + (x.precip ?? 0), 0) >= 1).length;
  return { analogs, summary: { count: analogs.length, warmer, cooler, rainy } };
}
