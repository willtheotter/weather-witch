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
