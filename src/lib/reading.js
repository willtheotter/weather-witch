// The witch's reading: a short plain-language summary of what matters.
// buildReading() is rule-based and instant. buildFacts() packages the same
// inputs for the optional AI-written version from the Worker.

import { UNIT_SYSTEMS } from '../config.js';
import { describeWeather } from '../utils/weatherCodes.js';
import { dayName, placeLabel, round } from '../utils/format.js';
import { currentHourIndex, whenLabel } from './time.js';
import { tempDeltaToF } from './units.js';
import { language, t } from '../i18n/i18n.js';

const capitalize = (s) => s.charAt(0).toUpperCase() + s.slice(1);

export function monthDayLabel(monthDay) {
  const d = new Date(`2001-${monthDay}T12:00:00`);
  return d.toLocaleDateString(language() === 'es' ? 'es-US' : 'en-US', { month: 'long', day: 'numeric' });
}

// Each rule returns a sentence or null. They're shared by the full reading
// (Future) and the one-line reading (Now).
function rainSoon(forecast) {
  const h = forecast.hourly;
  const start = currentHourIndex(forecast);
  const k = h.time.slice(start, start + 12).findIndex((_, j) => (h.precipitation_probability[start + j] ?? 0) >= 40);
  if (k === -1) return null;
  const i = start + k;
  return t('Rain chances reach {n}% by {when}.', { n: h.precipitation_probability[i], when: whenLabel(h.time[i]) });
}

function rainThisWeek(d) {
  for (let i = 1; i < Math.min(7, d.time.length); i++) {
    if ((d.precipitation_probability_max[i] ?? 0) >= 50) {
      return t('Rain is likely {day} ({n}% chance).', { day: dayName(d.time[i], { long: true }), n: d.precipitation_probability_max[i] });
    }
  }
  return null;
}

/** The first day-to-day swing of 10 °F or more in the next week (from day `from`). */
function bigSwing(d, units, from = 1, to = 7) {
  for (let i = from; i < Math.min(to, d.time.length); i++) {
    const diff = d.temperature_2m_max[i] - d.temperature_2m_max[i - 1];
    if (Math.abs(tempDeltaToF(diff, units)) >= 10) {
      return capitalize(
        t(diff < 0 ? '{day} turns much cooler, about {n}° below the day before.' : '{day} turns much warmer, about {n}° above the day before.', {
          day: dayName(d.time[i], { long: true }),
          n: round(Math.abs(diff)),
        })
      );
    }
  }
  return null;
}

export function buildReading({ place, forecast, signals = [], confidence = [], context, ensembleDays = [], units }) {
  const d = forecast.daily;
  const lines = [];

  const sky = t(describeWeather(d.weather_code[0]).label).toLowerCase();
  const headline = capitalize(
    t('{sky} in {place} today, with a high of {high}° and a low of {low}°.', { sky, place: place.name, high: round(d.temperature_2m_max[0]), low: round(d.temperature_2m_min[0]) })
  );

  const soon = rainSoon(forecast);
  if (soon) lines.push(soon);

  signals
    .filter((s) => s.level === 'high' || s.level === 'moderate')
    .slice(0, 2)
    .forEach((s) => lines.push(s.summary));

  const wet = rainThisWeek(d);
  if (wet) lines.push(wet);

  const swing = bigSwing(d, units);
  if (swing) lines.push(swing);

  const tomorrow = ensembleDays[1]?.high;
  if (tomorrow && tempDeltaToF(tomorrow.p90 - tomorrow.p10, units) >= 8) {
    lines.push(t('Tomorrow’s high could land anywhere from {low}° to {high}°, most likely near {mid}°.', { low: round(tomorrow.p10), high: round(tomorrow.p90), mid: round(tomorrow.p50) }));
  }

  const unsure = confidence.slice(2, 7).find((c) => c.level === 'low');
  if (unsure) {
    lines.push(t('The models disagree about {day}, so treat that day as a rough sketch.', { day: dayName(unsure.date, { long: true }) }));
  }

  if (context?.percentile !== null && context?.percentile !== undefined) {
    const label = monthDayLabel(d.time[0].slice(5, 10));
    if (context.percentile >= 90) {
      lines.push(t('Today’s high would be warmer than {n}% of days around {date} since {year}.', { n: round(context.percentile), date: label, year: context.firstYear }));
    } else if (context.percentile <= 10) {
      lines.push(t('Today’s high would be cooler than {n}% of days around {date} since {year}.', { n: round(100 - context.percentile), date: label, year: context.firstYear }));
    }
  }

  return { headline, lines };
}

/**
 * The single most useful sentence for Now, in order of urgency: rain in the
 * next hours, a strong local signal, a big change tomorrow, rain this week.
 * Uses only the forecast and signals, so it doesn't change as slower data
 * (history, ensembles) arrives.
 */
export function readingLine({ forecast, signals = [], units }) {
  const d = forecast.daily;
  return (
    rainSoon(forecast) ??
    signals.find((s) => s.level === 'high')?.summary ??
    bigSwing(d, units, 1, 2) ??
    rainThisWeek(d) ??
    bigSwing(d, units) ??
    t('A settled week: no rain or big temperature swings in sight.')
  );
}

/** Compact, unit-labelled facts for the AI-written reading. */
export function buildFacts({ place, forecast, signals = [], confidence = [], context, alerts = [], units }) {
  const u = UNIT_SYSTEMS[units];
  const d = forecast.daily;
  return {
    place: placeLabel(place),
    units: { temperature: u.temp, wind: u.wind, precipitation: u.precip },
    now: {
      temperature: round(forecast.current.temperature_2m),
      feelsLike: round(forecast.current.apparent_temperature),
      conditions: describeWeather(forecast.current.weather_code, forecast.current.is_day === 1).label,
      localTime: forecast.current.time,
    },
    days: d.time.slice(0, 7).map((date, i) => ({
      date,
      day: dayName(date, { long: true }),
      conditions: describeWeather(d.weather_code[i]).label,
      high: round(d.temperature_2m_max[i]),
      low: round(d.temperature_2m_min[i]),
      rainChance: d.precipitation_probability_max[i],
      gusts: round(d.wind_gusts_10m_max[i]),
      confidence: confidence[i]?.label,
    })),
    signals: signals.filter((s) => s.level !== 'none').map((s) => ({ title: s.title, level: s.level, detail: s.summary })),
    alerts: (alerts ?? []).map((a) => a.event),
    history: context?.percentile !== null && context?.percentile !== undefined
      ? { todayHighPercentile: round(context.percentile), since: context.firstYear }
      : null,
  };
}
