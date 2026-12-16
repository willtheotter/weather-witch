// The sky above a place: moon, planets, darkness, eclipses and other events,
// computed in the browser with astronomy-engine (no network).

import * as Astronomy from 'astronomy-engine';
import { nextPeaks, showersOn } from '../data/meteorShowers.js';

const { Body } = Astronomy;
const DAY = 86400000;
export const PLANETS = ['Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn'];

const PLANET_NOTES = {
  Mercury: 'low and brief, close to the horizon in twilight',
  Venus: 'the brightest point of light in the sky after the moon',
  Mars: 'a steady orange-red point',
  Jupiter: 'binoculars show up to four of its moons as tiny dots in a line',
  Saturn: 'a small telescope shows its rings',
};

export const observerFor = (place) => new Astronomy.Observer(place.latitude, place.longitude, place.elevation ?? 0);

/** Altitude and azimuth (degrees) of a body. */
export function position(body, observer, date) {
  const eq = Astronomy.Equator(body, date, observer, true, true);
  const hor = Astronomy.Horizon(date, observer, eq.ra, eq.dec, 'normal');
  return { altitude: hor.altitude, azimuth: hor.azimuth };
}

const DIRS = ['north', 'north-northeast', 'northeast', 'east-northeast', 'east', 'east-southeast', 'southeast', 'south-southeast', 'south', 'south-southwest', 'southwest', 'west-southwest', 'west', 'west-northwest', 'northwest', 'north-northwest'];
export const direction = (azimuth) => DIRS[Math.round((((azimuth % 360) + 360) % 360) / 22.5) % 16];

export function brightnessWord(mag) {
  if (mag < -3) return 'dazzling';
  if (mag < -1) return 'very bright';
  if (mag < 1) return 'bright';
  if (mag < 3) return 'easy to see';
  return 'faint';
}

const PHASES = [
  { name: 'New moon', glyph: '🌑' },
  { name: 'Waxing crescent', glyph: '🌒' },
  { name: 'First quarter', glyph: '🌓' },
  { name: 'Waxing gibbous', glyph: '🌔' },
  { name: 'Full moon', glyph: '🌕' },
  { name: 'Waning gibbous', glyph: '🌖' },
  { name: 'Last quarter', glyph: '🌗' },
  { name: 'Waning crescent', glyph: '🌘' },
];

/** Moon phase name, glyph and lit fraction at a moment. */
export function moonAt(date) {
  const angle = Astronomy.MoonPhase(date);
  const phase = PHASES[Math.round(angle / 45) % 8];
  const lit = Astronomy.Illumination(Body.Moon, date).phase_fraction;
  return { ...phase, angle, lit };
}

const toDate = (t) => (t ? t.date : null);

/**
 * Tonight from `now`: twilight and darkness, the moon, and which bright
 * planets climb at least 10° above the horizon while the sky is dark enough.
 * Times are Dates (format them in the place's time zone).
 */
export function tonight(place, now = new Date()) {
  const obs = observerFor(place);
  const sunNow = position(Body.Sun, obs, now).altitude;

  // Planet-watching window: civil dusk (sun 6° down) to civil dawn.
  const dusk = sunNow <= -6 ? now : toDate(Astronomy.SearchAltitude(Body.Sun, obs, -1, now, 1, -6));
  const dawn = dusk ? toDate(Astronomy.SearchAltitude(Body.Sun, obs, +1, dusk, 1, -6)) : null;
  // Truly dark: sun 18° down.
  const darkStart = sunNow <= -18 ? now : toDate(Astronomy.SearchAltitude(Body.Sun, obs, -1, now, 1, -18));
  const darkEnd = darkStart ? toDate(Astronomy.SearchAltitude(Body.Sun, obs, +1, darkStart, 1, -18)) : null;

  const moon = moonAt(dusk ?? now);
  const moonrise = toDate(Astronomy.SearchRiseSet(Body.Moon, obs, +1, new Date(now.getTime() - 6 * 3600000), 1.5));
  const moonset = toDate(Astronomy.SearchRiseSet(Body.Moon, obs, -1, new Date(now.getTime() - 6 * 3600000), 1.5));

  const planets = [];
  if (dusk && dawn) {
    for (const name of PLANETS) {
      let best = null;
      let first = null;
      let last = null;
      for (let t = dusk.getTime(); t <= dawn.getTime(); t += 15 * 60000) {
        const when = new Date(t);
        const p = position(Body[name], obs, when);
        if (p.altitude >= 10) {
          if (!first) first = when;
          last = when;
          if (!best || p.altitude > best.altitude) best = { ...p, time: when };
        }
      }
      if (best) {
        const mag = Astronomy.Illumination(Body[name], best.time).mag;
        planets.push({ name, mag, brightness: brightnessWord(mag), best, first, last, note: PLANET_NOTES[name] });
      }
    }
  }
  planets.sort((a, b) => a.mag - b.mag);

  // Is the moon up during the dark hours (it washes out faint stars)?
  let moonUpDark = false;
  if (darkStart && darkEnd) {
    for (let t = darkStart.getTime(); t <= darkEnd.getTime(); t += 30 * 60000) {
      if (position(Body.Moon, obs, new Date(t)).altitude > 0) {
        moonUpDark = true;
        break;
      }
    }
  }

  return {
    dusk,
    dawn,
    darkStart,
    darkEnd,
    polar: !dusk || !dawn,
    moon: { ...moon, rise: moonrise, set: moonset, upInDark: moonUpDark },
    planets,
    showers: showersOn(dusk ?? now),
  };
}

const FULL_MOON_NAMES = ['Wolf', 'Snow', 'Worm', 'Pink', 'Flower', 'Strawberry', 'Buck', 'Sturgeon', 'Harvest', 'Hunter’s', 'Beaver', 'Cold'];

/** New and full moons in the next `days`. */
export function moonPhasesAhead(from, days = 120) {
  const out = [];
  let q = Astronomy.SearchMoonQuarter(from);
  while (q.time.date - from <= days * DAY) {
    if (q.quarter === 0) out.push({ kind: 'new-moon', date: q.time.date, title: 'New moon', detail: 'The darkest nights of the month for stargazing.' });
    if (q.quarter === 2) {
      const name = FULL_MOON_NAMES[q.time.date.getUTCMonth()];
      out.push({ kind: 'full-moon', date: q.time.date, title: `Full moon (${name} Moon)`, detail: `Traditional North American name: the ${name} Moon.` });
    }
    q = Astronomy.NextMoonQuarter(q);
  }
  return out;
}

const ECLIPSE_WORDS = { penumbral: 'Penumbral', partial: 'Partial', annular: 'Annular', total: 'Total' };

/** Lunar eclipses with the moon above the horizon here, between two dates. */
export function lunarEclipsesSeen(place, from, to, { includePenumbral = false } = {}) {
  const obs = observerFor(place);
  const out = [];
  let e = Astronomy.SearchLunarEclipse(from);
  while (e.peak.date <= to) {
    const up = position(Body.Moon, obs, e.peak.date).altitude > 0;
    if (up && (includePenumbral || e.kind !== 'penumbral')) {
      out.push({
        kind: 'lunar-eclipse',
        eclipse: e.kind,
        date: e.peak.date,
        title: `${ECLIPSE_WORDS[e.kind]} lunar eclipse`,
        detail:
          e.kind === 'total'
            ? `The moon turns coppery red for about ${Math.round(e.sd_total * 2)} minutes.`
            : e.kind === 'partial'
              ? 'Earth’s shadow takes a bite out of the moon.'
              : 'A subtle dimming of the moon.',
      });
    }
    e = Astronomy.NextLunarEclipse(e.peak);
  }
  return out;
}

/** Solar eclipses visible from this exact spot, between two dates. */
export function solarEclipsesSeen(place, from, to) {
  const obs = observerFor(place);
  const out = [];
  let e = Astronomy.SearchLocalSolarEclipse(from, obs);
  while (e.peak.time.date <= to) {
    if (e.peak.altitude > 0) {
      const covered = Number.isFinite(e.obscuration) ? Math.round(e.obscuration * 100) : null;
      out.push({
        kind: 'solar-eclipse',
        eclipse: e.kind,
        date: e.peak.time.date,
        title: `${ECLIPSE_WORDS[e.kind] ?? 'Partial'} solar eclipse`,
        detail:
          e.kind === 'total'
            ? 'The moon covers the sun completely here. Use eclipse glasses for every phase except totality.'
            : `${covered !== null ? `About ${covered}% of the sun covered here. ` : ''}Never look at the sun without eclipse glasses.`,
        altitude: e.peak.altitude,
      });
    }
    e = Astronomy.NextLocalSolarEclipse(e.peak.time, obs);
  }
  return out;
}

/** Oppositions (outer planets closest and brightest) and greatest elongations (Mercury, Venus). */
export function planetEventsAhead(from, days = 365) {
  const out = [];
  const limit = from.getTime() + days * DAY;
  for (const name of ['Mars', 'Jupiter', 'Saturn']) {
    const t = Astronomy.SearchRelativeLongitude(Body[name], 0, from);
    if (t && t.date.getTime() <= limit) {
      out.push({ kind: 'opposition', date: t.date, title: `${name} at opposition`, detail: `${name} is opposite the sun: up all night and at its brightest for the year.` });
    }
  }
  for (const name of ['Mercury', 'Venus']) {
    let start = from;
    for (let k = 0; k < 4; k++) {
      const e = Astronomy.SearchMaxElongation(Body[name], start);
      if (!e || e.time.date.getTime() > limit) break;
      out.push({
        kind: 'elongation',
        date: e.time.date,
        title: `${name} at its greatest ${e.visibility === 'evening' ? 'evening' : 'morning'} elongation`,
        detail: `${name} is ${Math.round(e.elongation)}° from the sun, easiest to see ${e.visibility === 'evening' ? 'in the west after sunset' : 'in the east before sunrise'}.`,
      });
      start = new Date(e.time.date.getTime() + 10 * DAY);
    }
  }
  return out;
}

/** Close pairings (under 3°) of bright planets, at least 15° from the sun. */
export function conjunctionsAhead(from, days = 120) {
  const out = [];
  const names = ['Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn'];
  for (let i = 0; i < names.length; i++) {
    for (let j = i + 1; j < names.length; j++) {
      const sep = [];
      for (let d = 0; d <= days; d++) {
        const date = new Date(from.getTime() + d * DAY);
        const a = Astronomy.GeoVector(Body[names[i]], date, true);
        const b = Astronomy.GeoVector(Body[names[j]], date, true);
        sep.push({ date, angle: Astronomy.AngleBetween(a, b) });
      }
      for (let d = 1; d < sep.length - 1; d++) {
        const s = sep[d];
        if (s.angle < 3 && s.angle <= sep[d - 1].angle && s.angle <= sep[d + 1].angle) {
          const fromSun = Math.min(Astronomy.AngleFromSun(Body[names[i]], s.date), Astronomy.AngleFromSun(Body[names[j]], s.date));
          if (fromSun >= 15) {
            out.push({
              kind: 'conjunction',
              date: s.date,
              title: `${names[i]} and ${names[j]} side by side`,
              detail: `Just ${s.angle.toFixed(1)}° apart, about ${Math.max(1, Math.round(s.angle * 2))} moon-widths.`,
            });
          }
        }
      }
    }
  }
  return out;
}

/** Everything coming up in the sky over the next few months, plus eclipses further out. */
export function skyAhead(place, from = new Date()) {
  const soon = [
    ...moonPhasesAhead(from, 100),
    ...planetEventsAhead(from, 100),
    ...conjunctionsAhead(from, 100),
    ...nextPeaks(from, 100).map((s) => ({
      kind: 'meteors',
      date: s.date,
      title: `${s.name} meteor shower peaks`,
      detail: `${s.note} Up to about ${s.zhr} an hour under ideal skies; the moon will be ${Math.round(moonAt(s.date).lit * 100)}% lit.`,
    })),
  ].sort((a, b) => a.date - b.date);
  const later = new Date(from.getTime() + 5 * 365 * DAY);
  const eclipses = [...lunarEclipsesSeen(place, from, later), ...solarEclipsesSeen(place, from, later)].sort((a, b) => a.date - b.date);
  return { soon, eclipses };
}
