// Small judgments the weather cards make about a series: is pressure
// falling, did a front likely pass, how strong is the sun, does it feel muggy.
import { membersOf, quantile } from '../../lib/ensemble.js';

/**
 * Pressure change over the last 3 hours, in hPa, called the way forecasters
 * do: more than 1 hPa either way is falling or rising.
 */
export function pressureTrend(rows, nowIndex, key = 'hpa') {
  const now = rows[nowIndex]?.[key];
  const before = rows[nowIndex - 3]?.[key];
  if (!Number.isFinite(now) || !Number.isFinite(before)) return null;
  const change = now - before;
  return { change, word: change <= -1 ? 'falling' : change >= 1 ? 'rising' : 'steady' };
}

const turn = (a, b) => {
  const d = Math.abs(a - b) % 360;
  return d > 180 ? 360 - d : d;
};

/**
 * Likely front passages: a pressure trough that fell at least `drop` hPa in
 * the `hours` before and rose as much after. If the wind veers or backs by
 * 45° or more across it, that's noted too: the classic sign of a front.
 */
export function frontPassages(rows, { key = 'hpa', dirKey = 'dir', hours = 6, drop = 1.5 } = {}) {
  const out = [];
  for (let i = hours; i < rows.length - hours; i++) {
    const p = rows[i][key];
    if (!Number.isFinite(p)) continue;
    const around = rows.slice(i - hours, i + hours + 1).map((r) => r[key]);
    if (around.some((v) => !Number.isFinite(v)) || p > Math.min(...around)) continue;
    if (around[0] - p < drop || around.at(-1) - p < drop) continue;
    const a = rows[i - 3]?.[dirKey];
    const b = rows[i + 3]?.[dirKey];
    out.push({ t: rows[i].t, hpa: p, windShift: Number.isFinite(a) && Number.isFinite(b) && turn(a, b) >= 45 });
    i += hours;
  }
  return out;
}

/** WHO UV index levels. */
export const UV_LEVELS = [
  { min: 0, label: 'Low', color: '#5fb36b' },
  { min: 3, label: 'Moderate', color: '#e5c84a' },
  { min: 6, label: 'High', color: '#f0883a' },
  { min: 8, label: 'Very high', color: '#e0453a' },
  { min: 11, label: 'Extreme', color: '#a259d9' },
];
export const uvLevel = (uv) => [...UV_LEVELS].reverse().find((l) => uv >= l.min) ?? UV_LEVELS[0];

/** How a dew point feels, given in °F. */
export function dewFeel(dewF) {
  if (!Number.isFinite(dewF)) return null;
  if (dewF < 40) return 'dry';
  if (dewF < 55) return 'comfortable';
  if (dewF < 65) return 'a little sticky';
  if (dewF < 70) return 'muggy';
  return 'oppressive';
}

/** The 10th to 90th percentile of the members at each hour: { [isoTime]: [low, high] }. */
export function ensembleRange(hourly, variable = 'temperature_2m') {
  const members = membersOf(hourly, variable);
  const out = {};
  (hourly?.time ?? []).forEach((time, i) => {
    const v = members
      .map((m) => m[i])
      .filter(Number.isFinite)
      .sort((a, b) => a - b);
    if (v.length >= 5) out[time] = [quantile(v, 0.1), quantile(v, 0.9)];
  });
  return out;
}
