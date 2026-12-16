// Regional weather signals: patterns that matter in a particular place.
// Each detector reads the main forecast (in the user's units) and returns
//   { id, title, level: 'none' | 'low' | 'moderate' | 'high', summary }
// Add a region by adding an entry to REGIONS and a detector below.

import { UNIT_SYSTEMS } from '../config.js';
import { fosbergIndex, fireRating } from './fireWeather.js';
import { fromMph, toF, toMph } from './units.js';
import { currentHourIndex, whenLabel, windowLabel } from './time.js';
import { dayName, formatClock, round } from '../utils/format.js';
import { hourMatches, windEventsFor } from './windEvents.js';

export const REGIONS = {
  socal: {
    label: 'Southern California',
    contains: (p) => p.latitude >= 32.4 && p.latitude <= 35.8 && p.longitude >= -121 && p.longitude <= -114.1,
  },
  californiaCoast: {
    label: 'California coast',
    contains: (p) => p.latitude >= 32.4 && p.latitude <= 42 && p.longitude >= -124.6 && p.longitude <= -117.0,
  },
  greatLakes: {
    label: 'Great Lakes',
    contains: (p) => p.latitude >= 41 && p.latitude <= 47.5 && p.longitude >= -92.5 && p.longitude <= -75.5,
  },
  desertSouthwest: {
    label: 'Desert Southwest',
    contains: (p) => p.latitude >= 31 && p.latitude <= 37.5 && p.longitude >= -115.5 && p.longitude <= -103,
  },
};

export const inRegion = (place, id) => REGIONS[id].contains(place);

function nextHours(forecast, count) {
  const start = currentHourIndex(forecast);
  const end = Math.min(start + count, forecast.hourly.time.length);
  const out = [];
  for (let i = start; i < end; i++) out.push(i);
  return out;
}

export function santaAna(forecast, units) {
  const h = forecast.hourly;
  const u = UNIT_SYSTEMS[units];
  const hits = nextHours(forecast, 72).filter((i) => {
    const dir = h.wind_direction_10m[i];
    return dir >= 0 && dir <= 100 && toMph(h.wind_gusts_10m[i], units) >= 25 && h.relative_humidity_2m[i] <= 30;
  });
  const base = { id: 'santa-ana', title: 'Santa Ana winds' };
  if (hits.length < 3) return { ...base, level: 'none', summary: 'No Santa Ana pattern in the next three days.' };

  const maxGustMph = Math.max(...hits.map((i) => toMph(h.wind_gusts_10m[i], units)));
  const minRh = Math.min(...hits.map((i) => h.relative_humidity_2m[i]));
  return {
    ...base,
    level: maxGustMph >= 50 || minRh <= 10 ? 'high' : 'moderate',
    startTime: h.time[hits[0]],
    summary: `Dry offshore winds gusting to ${round(fromMph(maxGustMph, units))} ${u.wind}, humidity as low as ${minRh}%, ${windowLabel(
      h.time[hits[0]],
      h.time[hits[hits.length - 1]]
    )}.`,
  };
}

/** Any named local wind (Santa Ana, Diablo, Chinook…) over the next three days. */
export function windEvent(forecast, units, event) {
  const h = forecast.hourly;
  const u = UNIT_SYSTEMS[units];
  const hits = nextHours(forecast, 72).filter((i) =>
    hourMatches(event, {
      dir: h.wind_direction_10m[i],
      gustMph: toMph(h.wind_gusts_10m[i], units),
      rh: h.relative_humidity_2m[i],
    })
  );
  const base = { id: event.id, title: event.name };
  if (hits.length < 3) return { ...base, level: 'none', summary: `No ${event.name.replace(/^The /, '').toLowerCase()} pattern in the next three days.` };
  const maxGustMph = Math.max(...hits.map((i) => toMph(h.wind_gusts_10m[i], units)));
  const minRh = Math.min(...hits.map((i) => h.relative_humidity_2m[i]));
  const dry = event.rhMax !== null;
  return {
    ...base,
    level: maxGustMph >= 50 || (dry && minRh <= 10) ? 'high' : 'moderate',
    startTime: h.time[hits[0]],
    summary: `${dry ? 'Dry winds' : 'Winds'} gusting to ${round(fromMph(maxGustMph, units))} ${u.wind}${dry ? `, humidity as low as ${minRh}%` : ''}, ${windowLabel(
      h.time[hits[0]],
      h.time[hits[hits.length - 1]]
    )}. ${event.what}`,
  };
}

export function fireWeather(forecast, units) {
  const h = forecast.hourly;
  let peak = { index: 0, i: null };
  for (const i of nextHours(forecast, 72)) {
    const index = fosbergIndex(toF(h.temperature_2m[i], units), h.relative_humidity_2m[i], toMph(h.wind_speed_10m[i], units));
    if (index > peak.index) peak = { index, i };
  }
  const rating = fireRating(peak.index);
  return {
    id: 'fire-weather',
    title: 'Fire weather',
    level: rating.level,
    rating: rating.label,
    value: Math.round(peak.index),
    summary:
      peak.i === null
        ? 'Fire weather data is unavailable.'
        : `${rating.label} over the next three days, peaking ${whenLabel(h.time[peak.i])} (index ${Math.round(
            peak.index
          )} of 100). Weather-only estimate; follow official red flag warnings.`,
  };
}

function marineDay(forecast, date) {
  const h = forecast.hourly;
  const hours = [];
  h.time.forEach((t, i) => {
    if (t.startsWith(date)) hours.push(i);
  });
  const six = hours.find((i) => h.time[i].slice(11, 13) === '06');
  if (six === undefined || h.cloud_cover_low[six] < 60) return null;
  const clear = hours.find((i) => Number(h.time[i].slice(11, 13)) >= 7 && h.cloud_cover_low[i] < 40);
  if (clear === undefined || Number(h.time[clear].slice(11, 13)) > 15) return { lingers: true };
  return { clearsAt: formatClock(h.time[clear]) };
}

export function marineLayer(forecast) {
  const today = forecast.daily.time[0];
  const tomorrow = forecast.daily.time[1];
  const nowHour = Number(forecast.current.time.slice(11, 13));
  const parts = [];
  const todayInfo = nowHour < 12 ? marineDay(forecast, today) : null;
  const tomorrowInfo = marineDay(forecast, tomorrow);
  const describe = (info, label) =>
    info.lingers ? `gray ${label}, likely lingering most of the day` : `gray start ${label}, clearing around ${info.clearsAt}`;
  if (todayInfo) parts.push(describe(todayInfo, 'today'));
  if (tomorrowInfo) parts.push(describe(tomorrowInfo, 'tomorrow'));
  const base = { id: 'marine-layer', title: 'Marine layer' };
  if (!parts.length) return { ...base, level: 'none', summary: 'No marine layer expected today or tomorrow morning.' };
  const text = parts.join('; ');
  return { ...base, level: 'low', summary: `${text.charAt(0).toUpperCase()}${text.slice(1)}.` };
}

export function lakeEffect(forecast, units) {
  const h = forecast.hourly;
  const hits = nextHours(forecast, 72).filter((i) => {
    const dir = h.wind_direction_10m[i];
    return h.snowfall[i] > 0 && dir >= 200 && dir <= 340 && toF(h.temperature_2m[i], units) <= 34;
  });
  const total = hits.reduce((sum, i) => sum + h.snowfall[i], 0);
  const inches = units === 'metric' ? total / 2.54 : total;
  const base = { id: 'lake-effect', title: 'Lake-effect snow' };
  if (inches < 1) return { ...base, level: 'none', summary: 'No lake-effect snow pattern in the next three days.' };
  return {
    ...base,
    level: inches >= 6 ? 'high' : 'moderate',
    summary: `Snow bands off the lakes could add about ${round(total, 1)} ${UNIT_SYSTEMS[units].snow} ${windowLabel(
      h.time[hits[0]],
      h.time[hits[hits.length - 1]]
    )}. Totals vary sharply over short distances.`,
  };
}

export function monsoon(forecast) {
  const month = Number(forecast.current.time.slice(5, 7));
  const base = { id: 'monsoon', title: 'Monsoon storms' };
  if (month < 6 || month > 9) return { ...base, level: 'none', summary: 'Outside monsoon season.' };
  const h = forecast.hourly;
  const storms = nextHours(forecast, 72).filter((i) => h.weather_code[i] >= 95);
  if (!storms.length) return { ...base, level: 'none', summary: 'No monsoon thunderstorms expected in the next three days.' };
  return {
    ...base,
    level: 'moderate',
    summary: `Thunderstorms possible starting ${whenLabel(h.time[storms[0]])}. Watch for flash flooding, blowing dust and lightning.`,
  };
}

export function heatAndFreeze(forecast, units) {
  const d = forecast.daily;
  const days = d.time.slice(0, 6).map((date, i) => ({ date, high: toF(d.temperature_2m_max[i], units), low: toF(d.temperature_2m_min[i], units) }));
  const hot = days.filter((x) => x.high >= 95);
  const freeze = days.filter((x) => x.low <= 32);
  const out = [];
  if (hot.length) {
    const peak = hot.reduce((a, b) => (b.high > a.high ? b : a));
    out.push({
      id: 'heat',
      title: 'Heat',
      level: peak.high >= 105 || hot.length >= 3 ? 'high' : 'moderate',
      summary: `${hot.length} hot ${hot.length === 1 ? 'day' : 'days'} ahead, peaking ${dayName(peak.date, { long: true })} at ${round(
        d.temperature_2m_max[days.indexOf(peak)]
      )}°. Plan outdoor time for mornings.`,
    });
  }
  if (freeze.length) {
    out.push({
      id: 'freeze',
      title: 'Freeze',
      level: 'moderate',
      summary: `Lows at or below freezing on ${freeze.map((x) => dayName(x.date, { long: true })).join(', ')}. Protect pipes, plants and pets.`,
    });
  }
  return out;
}

/** All signals that apply to this place, most important first. */
export function detectSignals(place, forecast, units, alerts = []) {
  const signals = [];
  // Named local winds for this region (Santa Ana in SoCal, Chinook on the Front Range…).
  for (const event of windEventsFor(place)) signals.push(event.id === 'santa-ana' ? santaAna(forecast, units) : windEvent(forecast, units, event));
  signals.push(fireWeather(forecast, units));
  if (inRegion(place, 'californiaCoast')) signals.push(marineLayer(forecast));
  if (inRegion(place, 'greatLakes')) signals.push(lakeEffect(forecast, units));
  if (inRegion(place, 'desertSouthwest')) signals.push(monsoon(forecast));
  signals.push(...heatAndFreeze(forecast, units));

  // An official red flag warning outranks the weather-only fire estimate.
  const redFlag = alerts?.find((a) => /red flag/i.test(a.event));
  if (redFlag) {
    const fire = signals.find((s) => s.id === 'fire-weather');
    fire.level = 'high';
    fire.summary = `Red Flag Warning in effect. ${fire.summary}`;
  }

  const rank = { high: 0, moderate: 1, low: 2, none: 3 };
  return signals.sort((a, b) => rank[a.level] - rank[b.level]);
}
