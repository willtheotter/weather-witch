// "Best time to…": scores each forecast hour for an activity and finds the
// best windows in the next week. Works in °F and mph internally.

import { toF, toMph } from './units.js';
import { currentHourIndex } from './time.js';
import { t } from '../i18n/i18n.js';

const clamp = (v, lo = 0, hi = 100) => Math.max(lo, Math.min(hi, v));
// Penalty for being outside an ideal band.
const band = (v, lo, hi, perUnit) => (v < lo ? (lo - v) * perUnit : v > hi ? (v - hi) * perUnit : 0);
const STORM = (code) => code >= 95;
const WET = (code) => code >= 51;

export const ACTIVITIES = [
  {
    id: 'run',
    label: 'Run or walk',
    minHours: 1,
    when: 'day',
    score: (h) =>
      100 - band(h.feelsF, 45, 68, 3) - Math.max(0, h.pop - 20) * 0.8 - Math.max(0, h.gust - 20) * 2 - Math.max(0, h.rh - 80) * 0.6 - (STORM(h.code) ? 100 : 0),
  },
  {
    id: 'hike',
    label: 'Hike',
    minHours: 3,
    when: 'day',
    score: (h) =>
      100 - band(h.feelsF, 50, 75, 2.5) - h.pop * 1.0 - Math.max(0, h.gust - 25) * 2 - (WET(h.code) ? 30 : 0) - (STORM(h.code) ? 100 : 0),
  },
  {
    id: 'laundry',
    label: 'Dry laundry outside',
    minHours: 4,
    when: 'day',
    score: (h) =>
      h.pop > 15 || WET(h.code)
        ? 0
        : 100 - band(h.tempF, 60, 200, 2) - Math.max(0, h.rh - 55) * 1.2 - h.lowCloud * 0.4 + (h.wind >= 5 && h.wind <= 15 ? 5 : 0),
  },
  {
    id: 'stargaze',
    label: 'Stargaze',
    minHours: 2,
    when: 'night',
    score: (h) => (h.code >= 3 || h.pop > 20 ? 0 : 100 - (h.code === 2 ? 35 : h.code === 1 ? 10 : 0) - h.lowCloud * 0.8 - Math.max(0, h.rh - 85) * 1),
  },
  {
    id: 'beach',
    label: 'Beach or pool',
    minHours: 3,
    when: 'day',
    score: (h) => 100 - band(h.feelsF, 76, 92, 3) - (h.code >= 3 ? 30 : 0) - h.pop * 0.8 - Math.max(0, h.gust - 18) * 2 - (STORM(h.code) ? 100 : 0),
  },
];

/** Is a local ISO time in daylight (between that day's sunrise and sunset)? */
function daylight(time, daily) {
  const i = daily.time.indexOf(time.slice(0, 10));
  if (i < 0) return null;
  return time >= daily.sunrise[i] && time <= daily.sunset[i];
}

/** Each upcoming hour in °F/mph with what the scores need. */
export function hoursAhead(forecast, units, maxHours = 168) {
  const h = forecast.hourly;
  const start = currentHourIndex(forecast);
  const out = [];
  for (let i = start; i < Math.min(h.time.length, start + maxHours); i++) {
    out.push({
      time: h.time[i],
      tempF: toF(h.temperature_2m[i], units),
      feelsF: toF(h.apparent_temperature?.[i] ?? h.temperature_2m[i], units),
      rh: h.relative_humidity_2m?.[i] ?? 50,
      pop: h.precipitation_probability?.[i] ?? 0,
      code: h.weather_code?.[i] ?? 0,
      lowCloud: h.cloud_cover_low?.[i] ?? 0,
      wind: toMph(h.wind_speed_10m?.[i] ?? 0, units),
      gust: toMph(h.wind_gusts_10m?.[i] ?? h.wind_speed_10m?.[i] ?? 0, units),
      day: daylight(h.time[i], forecast.daily),
    });
  }
  return out;
}

/**
 * The best windows for an activity: runs of consecutive suitable hours at
 * least `minHours` long, ranked by average score, at most one per day.
 */
export function bestWindows(forecast, units, activityId, { limit = 3, threshold = 60 } = {}) {
  const activity = ACTIVITIES.find((a) => a.id === activityId);
  if (!activity || !forecast?.hourly) return [];
  const hours = hoursAhead(forecast, units).map((h) => ({
    ...h,
    score: (activity.when === 'day' ? h.day === true : h.day === false) ? clamp(activity.score(h)) : 0,
  }));

  const windows = [];
  let run = [];
  const close = () => {
    if (run.length >= activity.minHours) {
      // Best stretch of exactly minHours…max length inside the run.
      const avg = run.reduce((s, h) => s + h.score, 0) / run.length;
      windows.push({ start: run[0].time, end: run[run.length - 1].time, hours: run.length, score: Math.round(avg), sample: run[Math.floor(run.length / 2)] });
    }
    run = [];
  };
  for (const h of hours) {
    if (h.score >= threshold) run.push(h);
    else close();
  }
  close();

  const byDay = new Map();
  for (const w of windows.sort((a, b) => b.score - a.score || b.hours - a.hours)) {
    const day = w.start.slice(0, 10);
    if (!byDay.has(day)) byDay.set(day, w);
  }
  return [...byDay.values()].slice(0, limit);
}

/** A short reason from the middle hour of a window, in the user's units. */
export function windowReason(w, units) {
  const s = w.sample;
  const temp = units === 'metric' ? Math.round(((s.feelsF - 32) * 5) / 9) : Math.round(s.feelsF);
  const wind = units === 'metric' ? Math.round(s.gust * 1.609) : Math.round(s.gust);
  const parts = [t('feels like {n}°', { n: temp })];
  parts.push(s.pop <= 10 ? t('dry') : t('{n}% chance of rain', { n: s.pop }));
  parts.push(s.code <= 1 ? t('clear skies') : s.code === 2 ? t('some clouds') : t('cloudy'));
  parts.push(t('gusts to {n} {unit}', { n: wind, unit: units === 'metric' ? 'km/h' : 'mph' }));
  return parts.join(', ');
}

// Night windows belong to the evening they start: 2 AM stargazing is "tonight".
const dayKey = (time, activity) => {
  if (activity.when !== 'night') return time.slice(0, 10);
  const d = new Date(`${time.slice(0, 10)}T12:00:00Z`);
  if (Number(time.slice(11, 13)) < 12) d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
};

/** What spoiled a day's hours for an activity, in plain words (the most common problem). */
export function blocker(hours, activity) {
  const tally = new Map();
  const note = (why) => tally.set(why, (tally.get(why) ?? 0) + 1);
  for (const h of hours) {
    if (h.code >= 95) note('thunderstorms');
    else if (h.pop > 40 || h.code >= 51) note('rain likely');
    else if (activity.id === 'stargaze' && (h.code >= 2 || h.lowCloud > 40)) note('too cloudy');
    else if (activity.id === 'laundry' && h.rh > 60) note('too humid to dry');
    else if (h.gust > 30) note('too windy');
    else if (activity.id !== 'stargaze' && activity.id !== 'laundry' && h.feelsF > (activity.id === 'beach' ? 98 : 85)) note('too hot');
    else if (activity.id !== 'stargaze' && h.feelsF < (activity.id === 'beach' ? 72 : 38)) note('too cold');
    else note(activity.id === 'stargaze' ? 'too cloudy' : 'not quite right');
  }
  return t([...tally.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'no forecast');
}

/**
 * The best window today and tomorrow (tonight and tomorrow night for
 * stargazing). Each day is { date, window, why }: a window with its reason, or
 * null and what got in the way.
 */
export function todayAndTomorrow(forecast, units, activityId, { threshold = 60 } = {}) {
  const activity = ACTIVITIES.find((a) => a.id === activityId);
  if (!activity || !forecast?.hourly?.time?.length) return [];
  const all = hoursAhead(forecast, units, 60);
  if (!all.length) return [];
  const first = dayKey(all[0].time, activity);
  const next = new Date(`${first}T12:00:00Z`);
  next.setUTCDate(next.getUTCDate() + 1);
  const days = [first, next.toISOString().slice(0, 10)];
  const windows = bestWindows(forecast, units, activityId, { limit: 10, threshold });
  return days.map((date, i) => {
    const best = windows
      .filter((w) => dayKey(w.start, activity) === date)
      .sort((a, b) => b.score - a.score)[0];
    const label = t(i === 0 ? (activity.when === 'night' ? 'Tonight' : 'Today') : activity.when === 'night' ? 'Tomorrow night' : 'Tomorrow');
    if (best) return { date, label, window: best, why: windowReason(best, units) };
    const inDay = all.filter((h) => dayKey(h.time, activity) === date && (activity.when === 'day' ? h.day === true : h.day === false));
    return {
      date,
      label,
      window: null,
      why: inDay.length ? blocker(inDay, activity) : t(i === 0 ? 'no daylight left today' : 'no forecast'),
    };
  });
}
