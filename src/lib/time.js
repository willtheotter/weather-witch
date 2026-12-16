import { dayName, formatClock } from '../utils/format.js';

/** Index of the current hour in Open-Meteo's hourly arrays. */
export function currentHourIndex(forecast) {
  const thisHour = `${forecast.current.time.slice(0, 13)}:00`;
  const i = forecast.hourly.time.findIndex((t) => t >= thisHour);
  return i === -1 ? 0 : i;
}

/** "Tue 10 PM" from a local ISO string. */
export function whenLabel(isoLocal) {
  return `${dayName(isoLocal.slice(0, 10))} ${formatClock(isoLocal)}`;
}

export function windowLabel(startIso, endIso) {
  return `from ${whenLabel(startIso)} to ${whenLabel(endIso)}`;
}

/**
 * The clock time at a place right now, from Open-Meteo's utc_offset_seconds
 * (so it's the place's time, not the device's): "4:05 PM".
 */
export function localClock(offsetSeconds, nowMs = Date.now()) {
  const d = new Date(nowMs + (offsetSeconds ?? 0) * 1000);
  const h = d.getUTCHours();
  const m = d.getUTCMinutes();
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h >= 12 ? 'PM' : 'AM'}`;
}
