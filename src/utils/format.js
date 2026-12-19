import { language } from '../i18n/i18n.js';

// Dates follow the chosen language; clock times stay 12-hour in both.
const dateLocale = () => (language() === 'es' ? 'es-US' : 'en-US');
// Open-Meteo returns local times like "2026-10-27T06:58" (no offset) when
// timezone=auto. Parse them as plain text so the browser's own timezone
// never shifts the value.

export function formatClock(isoLocal) {
  if (!isoLocal) return '–';
  const [h, m] = isoLocal.slice(11, 16).split(':').map(Number);
  const suffix = h >= 12 ? 'PM' : 'AM';
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${suffix}`;
}

export function formatHour(isoLocal) {
  const h = Number(isoLocal.slice(11, 13));
  if (h === 0) return '12a';
  if (h === 12) return '12p';
  return h < 12 ? `${h}a` : `${h - 12}p`;
}

export function dayName(dateStr, { long = false } = {}) {
  const d = new Date(`${dateStr}T12:00:00`);
  return d.toLocaleDateString(dateLocale(), { weekday: long ? 'long' : 'short' });
}

export function shortDate(dateStr) {
  const d = new Date(`${dateStr}T12:00:00`);
  return d.toLocaleDateString(dateLocale(), { month: 'short', day: 'numeric' });
}

export function longDate(dateStr) {
  const d = new Date(`${dateStr}T12:00:00`);
  return d.toLocaleDateString(dateLocale(), { month: 'long', day: 'numeric', year: 'numeric' });
}

export function isoDate(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDays(date, days) {
  const d = new Date(date);
  d.setDate(d.getDate() + days);
  return d;
}

const COMPASS = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
export function compass(deg) {
  return COMPASS[Math.round(((deg % 360) + 360) % 360 / 22.5) % 16];
}

export function round(n, digits = 0) {
  if (n === null || n === undefined || Number.isNaN(n)) return '–';
  const f = 10 ** digits;
  return String(Math.round(n * f) / f);
}

export function placeLabel(place) {
  return [place.name, place.admin1, place.countryCode === 'US' ? null : place.country]
    .filter(Boolean)
    .join(', ');
}
