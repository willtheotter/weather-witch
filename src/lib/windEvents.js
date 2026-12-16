// Named local wind events. Each one is a direction band, a strength and
// (for the dry downslope winds) a humidity limit, inside a region box.
// Santa Ana keeps its original rules and id so existing readings still match.

import { membersOf } from './ensemble.js';

const box = (s, w, n, e) => (p) => p.latitude >= s && p.latitude <= n && p.longitude >= w && p.longitude <= e;

export const WIND_EVENTS = [
  {
    id: 'santa-ana',
    name: 'Santa Ana winds',
    contains: box(32.4, -121, 35.8, -114.1),
    dir: [0, 100],
    gustMph: 25,
    rhMax: 30,
    what: 'Dry offshore winds that sharply raise fire danger.',
  },
  {
    id: 'sundowner',
    name: 'Sundowner winds',
    contains: box(34.3, -120.6, 34.75, -119.3),
    dir: [320, 40],
    gustMph: 30,
    rhMax: 40,
    what: 'Evening downslope winds off the Santa Ynez Mountains, a known fire risk for Santa Barbara.',
  },
  {
    id: 'diablo',
    name: 'Diablo winds',
    contains: box(36.5, -123.6, 40.5, -120.8),
    dir: [0, 90],
    gustMph: 25,
    rhMax: 25,
    what: 'Hot, dry offshore winds in Northern California that drive the region’s worst fires.',
  },
  {
    id: 'chinook',
    name: 'Chinook winds',
    contains: box(37, -106.3, 52, -103.8),
    dir: [230, 310],
    gustMph: 35,
    rhMax: 35,
    what: 'Warm, dry winds down the east side of the Rockies: big temperature jumps, fast snowmelt and fire risk.',
  },
  {
    id: 'noreaster',
    name: 'Nor’easter winds',
    contains: box(36.5, -77, 46, -66),
    dir: [0, 90],
    gustMph: 35,
    rhMax: null,
    what: 'Strong northeast winds from coastal storms: coastal flooding, beach erosion and heavy rain or snow.',
  },
  {
    id: 'mistral',
    name: 'The mistral',
    contains: box(42.8, 3.2, 45.8, 7.5),
    dir: [300, 20],
    gustMph: 40,
    rhMax: null,
    what: 'A cold, dry north wind down the Rhône valley; it clears skies but fans fires.',
  },
  {
    id: 'foehn',
    name: 'Föhn winds',
    contains: box(46.3, 6.5, 48.2, 13.5),
    dir: [150, 220],
    gustMph: 35,
    rhMax: 45,
    what: 'Warm, dry winds down the north side of the Alps.',
  },
  {
    id: 'bora',
    name: 'The bora',
    contains: box(42.5, 13, 46, 17.5),
    dir: [0, 75],
    gustMph: 40,
    rhMax: null,
    what: 'Fierce, gusty northeast winds along the Adriatic coast; dangerous for drivers and boats.',
  },
  {
    id: 'sirocco',
    name: 'The sirocco',
    contains: box(35, 11, 40.5, 19),
    dir: [110, 200],
    gustMph: 30,
    rhMax: null,
    what: 'Hot southeast winds from the Sahara: dust, heat and rough seas.',
  },
  {
    id: 'zonda',
    name: 'The zonda',
    contains: box(-36, -69.5, -28, -65.5),
    dir: [240, 330],
    gustMph: 30,
    rhMax: 30,
    what: 'Hot, dry winds down the east side of the Andes in Argentina.',
  },
];

/** All wind events that apply to a place (usually zero or one, sometimes two). */
export const windEventsFor = (place) => WIND_EVENTS.filter((e) => e.contains(place));

/** Is a wind direction inside the event's band? Bands may wrap past north. */
export function inBand(dir, [from, to]) {
  if (typeof dir !== 'number' || Number.isNaN(dir)) return false;
  return from <= to ? dir >= from && dir <= to : dir >= from || dir <= to;
}

/** Does one hour meet the event's rules? Wind in mph. */
export function hourMatches(event, { dir, gustMph, speedMph, rh }) {
  if (!inBand(dir, event.dir)) return false;
  const strong = typeof gustMph === 'number' ? gustMph >= event.gustMph : typeof speedMph === 'number' && speedMph >= event.gustMph * 0.6;
  if (!strong) return false;
  return event.rhMax === null || (typeof rh === 'number' && rh <= event.rhMax);
}

/**
 * Chance of an event day for each of the next days from ensemble members
 * (mph): the share of members with at least 3 qualifying hours that day.
 */
export function windEventOdds(data, event) {
  const h = data?.hourly;
  if (!h) return [];
  const dirs = membersOf(h, 'wind_direction_10m');
  const gusts = membersOf(h, 'wind_gusts_10m');
  const speeds = membersOf(h, 'wind_speed_10m');
  const rh = membersOf(h, 'relative_humidity_2m');
  const useGusts = gusts.length === dirs.length && gusts.length > 0;
  const memberCount = Math.min(dirs.length, useGusts ? gusts.length : speeds.length, event.rhMax === null ? Infinity : rh.length);
  if (!memberCount || !Number.isFinite(memberCount)) return [];

  const dates = [...new Set(h.time.map((t) => t.slice(0, 10)))];
  const dateIndex = new Map(dates.map((d, i) => [d, i]));
  const counts = dates.map(() => new Array(memberCount).fill(0));
  h.time.forEach((t, k) => {
    const i = dateIndex.get(t.slice(0, 10));
    for (let m = 0; m < memberCount; m++) {
      const hit = hourMatches(event, {
        dir: dirs[m][k],
        gustMph: useGusts ? gusts[m][k] : undefined,
        speedMph: useGusts ? undefined : speeds[m][k],
        rh: rh[m]?.[k],
      });
      if (hit) counts[i][m] += 1;
    }
  });
  return dates.map((date, i) => ({ date, probability: counts[i].filter((c) => c >= 3).length / memberCount, members: memberCount }));
}
