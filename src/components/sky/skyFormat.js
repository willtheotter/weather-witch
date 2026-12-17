// Times and dates in the selected place's time zone (not the browser's).
export const clock = (date, tz) =>
  date ? date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', timeZone: tz || undefined }) : '–';

export const day = (date, tz, opts = {}) =>
  date ? date.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric', timeZone: tz || undefined, ...opts }) : '–';

export const longDay = (date, tz) =>
  date ? date.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric', timeZone: tz || undefined }) : '–';

/** A Date as the place's local "YYYY-MM-DDTHH:00", to match forecast hours. */
export function localHour(date, offsetSeconds) {
  return new Date(date.getTime() + offsetSeconds * 1000).toISOString().slice(0, 13) + ':00';
}

export const KIND_GLYPH = {
  'new-moon': '●',
  'full-moon': '○',
  opposition: '✦',
  elongation: '✧',
  conjunction: '⁂',
  meteors: '☄',
  'lunar-eclipse': '◐',
  'solar-eclipse': '◑',
};
