// Plain-language lines for the Future page: the weekend at a glance, and how
// far ahead the forecast can be trusted. Pure functions, unit-tested.
import { dayName } from '../utils/format.js';

const weekday = (date) => new Date(`${date}T12:00:00Z`).getUTCDay();
const r = Math.round;

/**
 * The coming weekend (or the rest of it, if it's already here) within the
 * first 10 forecast days: { days, summary, daysOut }, or null if none.
 * `confidence` is the per-day list from modelConfidence (optional).
 */
export function weekendOutlook(daily, confidence = []) {
  const n = Math.min(daily.time.length, 10);
  let first = -1;
  for (let i = 0; i < n; i++) {
    const w = weekday(daily.time[i]);
    if (w === 6 || (w === 0 && i === 0)) {
      first = i;
      break;
    }
  }
  if (first === -1) return null;
  const idx = weekday(daily.time[first]) === 6 && first + 1 < daily.time.length ? [first, first + 1] : [first];

  const days = idx.map((i) => ({
    date: daily.time[i],
    name: i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : dayName(daily.time[i], { long: true }),
    high: daily.temperature_2m_max[i],
    low: daily.temperature_2m_min[i],
    pop: daily.precipitation_probability_max[i] ?? 0,
    code: daily.weather_code[i],
    level: confidence[i]?.level,
  }));

  let summary;
  if (days.length === 1) {
    const d = days[0];
    summary = d.pop >= 50 ? `Rain is likely today (${d.pop}% chance).` : `${d.pop < 30 ? 'Dry' : 'Mostly dry'} today, with a high of ${r(d.high)}°.`;
  } else if (days.every((d) => d.pop < 30)) {
    const [a, b] = days.map((d) => r(d.high));
    summary = Math.abs(a - b) <= 1 ? `A dry weekend, with highs around ${Math.max(a, b)}°.` : `A dry weekend, with highs of ${a}° and ${b}°.`;
  } else if (days.every((d) => d.pop >= 50)) {
    summary = `A wet weekend: rain is likely on both days.`;
  } else {
    const [better, worse] = days[0].pop <= days[1].pop ? days : [days[1], days[0]];
    summary = `${better.name} looks better: ${better.pop}% chance of rain against ${worse.pop}% ${worse.name === 'Tomorrow' ? 'tomorrow' : worse.name === 'Today' ? 'today' : `on ${worse.name}`}.`;
  }

  const daysOut = first;
  if (daysOut >= 5 || days.some((d) => d.level === 'low')) summary += ' It’s still several days out, so expect changes.';
  return { days, summary, daysOut };
}

/**
 * One sentence on how far ahead the forecast is firm, from the models'
 * agreement per day. null while model data is missing.
 */
export function confidenceNote(confidence = []) {
  const known = confidence.filter((c) => c && c.level !== 'limited');
  if (!known.length) return null;
  let last = -1;
  for (let i = 0; i < Math.min(confidence.length, 10); i++) {
    if (confidence[i]?.level === 'high' || confidence[i]?.level === 'medium') last = i;
    else break;
  }
  if (last >= 9) return 'The forecast models agree well for the next 10 days.';
  if (last < 1) return 'The forecast models already disagree about tomorrow, so plan loosely.';
  return `The forecast is fairly firm through ${dayName(confidence[last].date, { long: true })}; after that, treat it as a rough guide.`;
}
