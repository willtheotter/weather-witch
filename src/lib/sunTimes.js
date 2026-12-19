// Sun times for one place and date, from the sunrise equation (accurate to
// about a minute away from the poles). Small on purpose: the Witch's Almanac
// card on Now uses it without loading astronomy-engine.

import { t } from '../i18n/i18n.js';

const RAD = Math.PI / 180;
const J2000 = 2451545;
const DAY = 86400000;
const toJulian = (ms) => ms / DAY + 2440587.5;
const fromJulian = (j) => Math.round((j - 2440587.5) * DAY);

/**
 * When the sun's center crosses `altitude` degrees on `date` (YYYY-MM-DD, the
 * place's own calendar day), rising and setting, as epoch ms. -0.833° is
 * sunrise and sunset; 6° ends the morning golden hour and starts the evening
 * one. Nulls when the sun never gets there (polar day or night).
 */
export function sunCrossing(latitude, longitude, date, altitude = -0.833) {
  const n = Math.round(toJulian(Date.parse(`${date}T12:00:00Z`)) - J2000 + 0.0008);
  const jStar = n - longitude / 360;
  const M = (357.5291 + 0.98560028 * jStar) % 360;
  const C = 1.9148 * Math.sin(M * RAD) + 0.02 * Math.sin(2 * M * RAD) + 0.0003 * Math.sin(3 * M * RAD);
  const lambda = (M + C + 180 + 102.9372) % 360;
  const transit = J2000 + jStar + 0.0053 * Math.sin(M * RAD) - 0.0069 * Math.sin(2 * lambda * RAD);
  const sinDec = Math.sin(lambda * RAD) * Math.sin(23.4397 * RAD);
  const cosDec = Math.cos(Math.asin(sinDec));
  const cosW = (Math.sin(altitude * RAD) - Math.sin(latitude * RAD) * sinDec) / (Math.cos(latitude * RAD) * cosDec);
  const noon = fromJulian(transit);
  if (cosW > 1 || cosW < -1) return { rise: null, set: null, noon };
  const w = Math.acos(cosW) / RAD;
  return { rise: fromJulian(transit - w / 360), set: fromJulian(transit + w / 360), noon };
}

const previousDay = (date) => new Date(Date.parse(`${date}T12:00:00Z`) - DAY).toISOString().slice(0, 10);

/**
 * Today's sun for the almanac card: sunrise, sunset, both golden hours, day
 * length in minutes and its change since yesterday (in seconds).
 */
export function sunDay(latitude, longitude, date) {
  const today = sunCrossing(latitude, longitude, date);
  const yesterday = sunCrossing(latitude, longitude, previousDay(date));
  const six = sunCrossing(latitude, longitude, date, 6);
  const length = (d) => (d.rise && d.set ? (d.set - d.rise) / 60000 : null);
  const minutes = length(today);
  const before = length(yesterday);
  return {
    sunrise: today.rise,
    sunset: today.set,
    noon: today.noon,
    // With the sun never 6° up (deep winter far north), the whole day is golden.
    golden: today.rise && today.set
      ? { morning: [today.rise, six.rise ?? today.noon], evening: [six.set ?? today.noon, today.set] }
      : null,
    minutes,
    changeSeconds: minutes !== null && before !== null ? Math.round((minutes - before) * 60) : null,
  };
}

/** "2 min 14 s longer than yesterday" */
export function changeLabel(seconds) {
  if (seconds === null) return null;
  if (Math.abs(seconds) < 5) return t('about the same as yesterday');
  const s = Math.abs(seconds);
  const m = Math.floor(s / 60);
  const parts = m ? `${m} min${s % 60 ? ` ${s % 60} s` : ''}` : `${s} s`;
  return t(seconds > 0 ? '{span} longer than yesterday' : '{span} shorter than yesterday', { span: parts });
}
