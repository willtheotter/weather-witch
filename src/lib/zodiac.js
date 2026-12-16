// Star signs and constellations, computed with astronomy-engine.
//
// Signs are the tropical zodiac astrology uses: twelve 30° slices of the
// ecliptic starting where the Sun is at the March equinox. Constellations are
// the real star patterns. Because Earth's axis slowly wobbles (precession),
// the two have drifted about 24° apart since the signs were set.

import * as Astronomy from 'astronomy-engine';
import { CONSTELLATIONS, SIGNS } from '../data/constellations.js';
import { direction, observerFor, position } from './sky.js';

const { Body } = Astronomy;
const DAY = 86400000;
export const ZODIAC_BODIES = ['Sun', 'Moon', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn'];

const norm = (deg) => ((deg % 360) + 360) % 360;
export const signOf = (longitude) => SIGNS[Math.floor(norm(longitude) / 30)];

/** Ecliptic longitude of date (degrees) as seen from Earth. */
export function eclipticLongitude(name, date) {
  if (name === 'Sun') return norm(Astronomy.SunPosition(date).elon);
  if (name === 'Moon') return norm(Astronomy.EclipticGeoMoon(date).lon);
  // Planets: J2000 ecliptic plus general precession (about 50.3″ a year),
  // which is plenty for deciding a sign.
  const j2000 = Astronomy.Ecliptic(Astronomy.GeoVector(Body[name], date, true)).elon;
  const years = (date.getTime() - Date.UTC(2000, 0, 1, 12)) / (365.25 * DAY);
  return norm(j2000 + 0.0139697 * years);
}

/** The real constellation behind a body right now. */
export function constellationOf(name, date) {
  const observer = new Astronomy.Observer(0, 0, 0);
  const eq = Astronomy.Equator(Body[name], date, observer, false, true);
  return Astronomy.Constellation(eq.ra, eq.dec).name;
}

/** Is the body's longitude decreasing (apparent retrograde)? */
export function isRetrograde(name, date) {
  if (name === 'Sun' || name === 'Moon') return false;
  const a = eclipticLongitude(name, new Date(date.getTime() - DAY / 2));
  const b = eclipticLongitude(name, new Date(date.getTime() + DAY / 2));
  let d = b - a;
  if (d > 180) d -= 360;
  if (d < -180) d += 360;
  return d < 0;
}

/** Sign, constellation and retrograde state for the Sun, Moon and planets. */
export function zodiacNow(date = new Date()) {
  return ZODIAC_BODIES.map((name) => {
    const lon = eclipticLongitude(name, date);
    return {
      name,
      sign: signOf(lon),
      degree: Math.floor(norm(lon) % 30),
      constellation: constellationOf(name, date),
      retrograde: isRetrograde(name, date),
    };
  });
}

/** The next times the Sun moves into a new sign. */
export function sunIngresses(from, count = 3) {
  const out = [];
  let lon = eclipticLongitude('Sun', from);
  let start = from;
  for (let k = 0; k < count; k++) {
    const target = (Math.floor(lon / 30) + 1) * 30;
    const t = Astronomy.SearchSunLongitude(norm(target), start, 40);
    if (!t) break;
    out.push({ date: t.date, sign: signOf(target + 0.01) });
    start = new Date(t.date.getTime() + DAY);
    lon = norm(target + 0.01);
  }
  return out;
}

/** The Moon's sign changes over the next `days` (to the nearest hour). */
export function moonIngresses(from, days = 7) {
  const out = [];
  let prev = signOf(eclipticLongitude('Moon', from));
  for (let h = 1; h <= days * 24; h++) {
    const date = new Date(from.getTime() + h * 3600000);
    const sign = signOf(eclipticLongitude('Moon', date));
    if (sign !== prev) out.push({ date, sign });
    prev = sign;
  }
  return out;
}

/**
 * When planets turn retrograde (station retrograde) or direct again over the
 * next `days`, found from the day-to-day change in longitude.
 */
export function retrogradeEvents(from, days = 180, bodies = ['Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn']) {
  const out = [];
  for (const name of bodies) {
    let prevLon = eclipticLongitude(name, from);
    let prevMotion = null;
    for (let d = 1; d <= days; d++) {
      const date = new Date(from.getTime() + d * DAY);
      const lon = eclipticLongitude(name, date);
      let motion = lon - prevLon;
      if (motion > 180) motion -= 360;
      if (motion < -180) motion += 360;
      if (prevMotion !== null && Math.sign(motion) !== Math.sign(prevMotion) && motion !== 0) {
        out.push({ name, date, kind: motion < 0 ? 'retrograde' : 'direct', sign: signOf(lon) });
      }
      prevLon = lon;
      prevMotion = motion;
    }
  }
  return out.sort((a, b) => a.date - b.date);
}

/** Constellations at least `minAltitude` up at a moment, highest first. */
export function constellationsUp(place, date, minAltitude = 25) {
  const obs = observerFor(place);
  return CONSTELLATIONS.map((c) => {
    const hor = Astronomy.Horizon(date, obs, c.ra, c.dec, 'normal');
    return { ...c, altitude: hor.altitude, azimuth: hor.azimuth, direction: direction(hor.azimuth) };
  })
    .filter((c) => c.altitude >= minAltitude)
    .sort((a, b) => b.altitude - a.altitude);
}

/**
 * The same evening hour on later dates: what will be up then, and what's new
 * compared with tonight (rising into the evening sky).
 */
export function constellationsAhead(place, evening, monthsList = [1, 3]) {
  const now = new Set(constellationsUp(place, evening).map((c) => c.name));
  return monthsList.map((months) => {
    const date = new Date(evening.getTime() + Math.round(months * 30.44) * DAY);
    const up = constellationsUp(place, date);
    return { months, date, up, rising: up.filter((c) => !now.has(c.name)) };
  });
}

/** The evening moment used for "tonight": an hour after full dark, or 9 PM. */
export function eveningMoment(sky, fallback) {
  if (sky?.darkStart) return new Date(sky.darkStart.getTime() + 3600000);
  if (sky?.dusk) return new Date(sky.dusk.getTime() + 2 * 3600000);
  return fallback;
}

export { position };
