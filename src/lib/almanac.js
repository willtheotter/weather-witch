// A month's almanac for one place: sun, moon, sky events and typical weather.
// Sun and moon come from astronomy-engine; typical weather from the daily
// record since 1940 (normals use 1991–2020).

import * as Astronomy from 'astronomy-engine';
import { lunarEclipsesSeen, moonAt, observerFor, solarEclipsesSeen, tonight } from './sky.js';
import { dayOfYear } from './climate.js';
import { eclipticLongitude, retrogradeEvents, signOf, sunIngresses, zodiacNow } from './zodiac.js';
import { METEOR_SHOWERS } from '../data/meteorShowers.js';
import { WEATHER_LORE } from '../data/weatherLore.js';

const HOUR = 3600000;
const QUARTERS = ['New moon', 'First quarter', 'Full moon', 'Last quarter'];
const QUARTER_GLYPHS = ['🌑', '🌓', '🌕', '🌗'];
const FULL_MOON_NAMES = ['Wolf', 'Snow', 'Worm', 'Pink', 'Flower', 'Strawberry', 'Buck', 'Sturgeon', 'Harvest', 'Hunter’s', 'Beaver', 'Cold'];
const isNum = (n) => typeof n === 'number' && !Number.isNaN(n);

/**
 * Typical weather for each calendar day (1991–2020, ±3 days) and month-level
 * statistics, from a record in the user's units { dates, tmax, tmin, precip }.
 * wetDay is the rain threshold in the same units (0.01 in or 0.25 mm).
 */
export function monthNormals(record, month, daysInMonth, wetDay) {
  if (!record?.dates?.length) return null;
  const mm = String(month + 1).padStart(2, '0');
  const doy = record.dates.map((d) => dayOfYear(d.slice(5, 10)));
  const years = record.dates.map((d) => Number(d.slice(0, 4)));

  const days = [];
  for (let d = 1; d <= daysInMonth; d++) {
    const target = dayOfYear(`${mm}-${String(d).padStart(2, '0')}`);
    let hi = 0;
    let lo = 0;
    let n = 0;
    for (let i = 0; i < doy.length; i++) {
      if (years[i] < 1991 || years[i] > 2020) continue;
      const diff = Math.abs(doy[i] - target);
      if (Math.min(diff, 365 - diff) > 3) continue;
      if (isNum(record.tmax[i]) && isNum(record.tmin[i])) {
        hi += record.tmax[i];
        lo += record.tmin[i];
        n += 1;
      }
    }
    days.push(n ? { high: hi / n, low: lo / n } : null);
  }

  // Month totals per year, then averaged over 1991–2020; records over all years.
  const perYear = new Map();
  let recordHigh = null;
  let recordLow = null;
  record.dates.forEach((date, i) => {
    if (date.slice(5, 7) !== mm) return;
    const y = years[i];
    if (isNum(record.tmax[i]) && (!recordHigh || record.tmax[i] > recordHigh.value)) recordHigh = { value: record.tmax[i], year: y };
    if (isNum(record.tmin[i]) && (!recordLow || record.tmin[i] < recordLow.value)) recordLow = { value: record.tmin[i], year: y };
    if (y < 1991 || y > 2020) return;
    const e = perYear.get(y) ?? { rain: 0, wet: 0, n: 0 };
    if (isNum(record.precip[i])) {
      e.rain += record.precip[i];
      if (record.precip[i] >= wetDay) e.wet += 1;
    }
    e.n += 1;
    perYear.set(y, e);
  });
  const full = [...perYear.values()].filter((e) => e.n >= daysInMonth - 1);
  return {
    days,
    rain: full.length ? full.reduce((s, e) => s + e.rain, 0) / full.length : null,
    wetDays: full.length ? full.reduce((s, e) => s + e.wet, 0) / full.length : null,
    recordHigh,
    recordLow,
  };
}

/**
 * Everything for one month. month is 0–11. offsetSeconds is the place's UTC
 * offset (from the forecast), used to find each local day.
 */
export function buildAlmanac(place, year, month, { record = null, offsetSeconds = 0, wetDay = 0.25 } = {}) {
  const obs = observerFor(place);
  const daysInMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const midnight = (d) => new Date(Date.UTC(year, month, d) - offsetSeconds * 1000);
  const localDay = (date) => {
    const local = new Date(date.getTime() + offsetSeconds * 1000);
    return local.getUTCFullYear() === year && local.getUTCMonth() === month ? local.getUTCDate() : null;
  };
  const start = midnight(1);
  const end = midnight(daysInMonth + 1);

  const normals = monthNormals(record, month, daysInMonth, wetDay);
  const days = [];
  for (let d = 1; d <= daysInMonth; d++) {
    const from = midnight(d);
    const rise = Astronomy.SearchRiseSet(Astronomy.Body.Sun, obs, +1, from, 1)?.date ?? null;
    const set = Astronomy.SearchRiseSet(Astronomy.Body.Sun, obs, -1, from, 1)?.date ?? null;
    days.push({
      day: d,
      weekday: new Date(Date.UTC(year, month, d)).getUTCDay(),
      sunrise: rise && localDay(rise) === d ? rise : null,
      sunset: set && localDay(set) === d ? set : null,
      daylightMin: rise && set && set > rise ? (set - rise) / 60000 : null,
      moon: moonAt(new Date(from.getTime() + 12 * HOUR)),
      // The Moon's sign at local noon, printed beside each day as old almanacs did.
      moonSign: signOf(eclipticLongitude('Moon', new Date(from.getTime() + 12 * HOUR))),
      normal: normals?.days[d - 1] ?? null,
      marks: [],
    });
  }

  // The four principal moon phases this month.
  const phases = [];
  let q = Astronomy.SearchMoonQuarter(start);
  while (q.time.date < end) {
    const d = localDay(q.time.date);
    if (d) {
      const name = q.quarter === 2 ? `Full moon, the ${FULL_MOON_NAMES[month]} Moon` : QUARTERS[q.quarter];
      phases.push({ quarter: q.quarter, date: q.time.date, day: d, name, glyph: QUARTER_GLYPHS[q.quarter] });
      days[d - 1].marks.push({ kind: 'phase', glyph: QUARTER_GLYPHS[q.quarter], label: QUARTERS[q.quarter] });
    }
    q = Astronomy.NextMoonQuarter(q);
  }

  // Meteor showers peaking or active this month.
  const mm = String(month + 1).padStart(2, '0');
  const showers = METEOR_SHOWERS.filter((s) => s.peak.startsWith(mm) || s.start.startsWith(mm) || s.end.startsWith(mm)).map((s) => {
    const peakDay = s.peak.startsWith(mm) ? Number(s.peak.slice(3)) : null;
    if (peakDay && days[peakDay - 1]) days[peakDay - 1].marks.push({ kind: 'meteors', glyph: '☄', label: `${s.name} peak` });
    const peakMoon = peakDay ? days[peakDay - 1]?.moon : null;
    return { ...s, peakDay, moonLit: peakMoon ? peakMoon.lit : null };
  });

  // Eclipses visible here this month.
  const eclipses = [...lunarEclipsesSeen(place, start, end), ...solarEclipsesSeen(place, start, end)].sort((a, b) => a.date - b.date);
  for (const e of eclipses) {
    const d = localDay(e.date);
    if (d) days[d - 1].marks.push({ kind: 'eclipse', glyph: e.kind === 'lunar-eclipse' ? '◐' : '◑', label: e.title });
  }

  // The zodiac: the Sun's sign change, planets turning retrograde or direct,
  // and where everything sits at mid-month.
  const sunChanges = sunIngresses(start, 2)
    .map((s) => ({ ...s, day: localDay(s.date) }))
    .filter((s) => s.day);
  for (const s of sunChanges) days[s.day - 1].marks.push({ kind: 'zodiac', glyph: s.sign.glyph, label: `Sun enters ${s.sign.name}` });
  const stations = retrogradeEvents(new Date(start.getTime() - 86400000), daysInMonth + 1)
    .map((r) => ({ ...r, day: localDay(r.date) }))
    .filter((r) => r.day);
  for (const r of stations) days[r.day - 1].marks.push({ kind: 'zodiac', glyph: '℞', label: `${r.name} ${r.kind === 'retrograde' ? 'retrograde' : 'direct'}` });
  const midMonth = zodiacNow(new Date(midnight(15).getTime() + 12 * HOUR));
  const zodiac = {
    sunStart: midMonth[0] && signOf(eclipticLongitude('Sun', start)),
    sunChanges,
    stations,
    planets: midMonth.filter((r) => r.name !== 'Sun' && r.name !== 'Moon'),
  };

  // Planets well placed in the evening around mid-month.
  const planets = tonight(place, new Date(midnight(15).getTime() + 12 * HOUR)).planets;

  const withDaylight = days.filter((d) => d.daylightMin !== null);
  const first = withDaylight[0];
  const last = withDaylight[withDaylight.length - 1];

  return {
    year,
    month,
    daysInMonth,
    firstWeekday: days[0].weekday,
    days,
    phases,
    showers,
    eclipses,
    planets,
    normals,
    zodiac,
    daylight: first && last ? { first: first.daylightMin, last: last.daylightMin, change: last.daylightMin - first.daylightMin } : null,
    lore: WEATHER_LORE[month],
  };
}
