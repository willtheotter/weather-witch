// The witch's reading: a short plain-language summary of what matters.
// buildReading() is rule-based and instant. buildFacts() packages the same
// inputs for the optional AI-written version from the Worker.

import { UNIT_SYSTEMS } from '../config.js';
import { describeWeather } from '../utils/weatherCodes.js';
import { dayName, placeLabel, round } from '../utils/format.js';
import { currentHourIndex, whenLabel } from './time.js';
import { tempDeltaToF } from './units.js';

const capitalize = (s) => s.charAt(0).toUpperCase() + s.slice(1);

export function monthDayLabel(monthDay) {
  const d = new Date(`2001-${monthDay}T12:00:00`);
  return d.toLocaleDateString('en-US', { month: 'long', day: 'numeric' });
}

export function buildReading({ place, forecast, signals = [], confidence = [], context, ensembleDays = [], units }) {
  const d = forecast.daily;
  const h = forecast.hourly;
  const lines = [];

  const sky = describeWeather(d.weather_code[0]).label.toLowerCase();
  const headline = `${capitalize(sky)} in ${place.name} today, with a high of ${round(d.temperature_2m_max[0])}° and a low of ${round(
    d.temperature_2m_min[0]
  )}°.`;

  const start = currentHourIndex(forecast);
  const soonRain = h.time.slice(start, start + 12).findIndex((_, k) => (h.precipitation_probability[start + k] ?? 0) >= 40);
  if (soonRain !== -1) {
    const i = start + soonRain;
    lines.push(`Rain chances reach ${h.precipitation_probability[i]}% by ${whenLabel(h.time[i])}.`);
  }

  signals
    .filter((s) => s.level === 'high' || s.level === 'moderate')
    .slice(0, 2)
    .forEach((s) => lines.push(s.summary));

  for (let i = 1; i < Math.min(7, d.time.length); i++) {
    if ((d.precipitation_probability_max[i] ?? 0) >= 50) {
      lines.push(`Rain is likely ${dayName(d.time[i], { long: true })} (${d.precipitation_probability_max[i]}% chance).`);
      break;
    }
  }

  for (let i = 1; i < Math.min(7, d.time.length); i++) {
    const diff = d.temperature_2m_max[i] - d.temperature_2m_max[i - 1];
    if (Math.abs(tempDeltaToF(diff, units)) >= 10) {
      lines.push(
        `${dayName(d.time[i], { long: true })} turns much ${diff < 0 ? 'cooler' : 'warmer'}, about ${round(Math.abs(diff))}° ${
          diff < 0 ? 'below' : 'above'
        } the day before.`
      );
      break;
    }
  }

  const tomorrow = ensembleDays[1]?.high;
  if (tomorrow && tempDeltaToF(tomorrow.p90 - tomorrow.p10, units) >= 8) {
    lines.push(
      `Tomorrow’s high could land anywhere from ${round(tomorrow.p10)}° to ${round(tomorrow.p90)}°, most likely near ${round(tomorrow.p50)}°.`
    );
  }

  const unsure = confidence.slice(2, 7).find((c) => c.level === 'low');
  if (unsure) {
    lines.push(`The models disagree about ${dayName(unsure.date, { long: true })}, so treat that day as a rough sketch.`);
  }

  if (context?.percentile !== null && context?.percentile !== undefined) {
    const label = monthDayLabel(d.time[0].slice(5, 10));
    if (context.percentile >= 90) {
      lines.push(`Today’s high would be warmer than ${round(context.percentile)}% of days around ${label} since ${context.firstYear}.`);
    } else if (context.percentile <= 10) {
      lines.push(`Today’s high would be cooler than ${round(100 - context.percentile)}% of days around ${label} since ${context.firstYear}.`);
    }
  }

  return { headline, lines };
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
