import { round } from '../utils/format.js';

const TIMES = {
  past: { glyph: '☾', motto: 'What was' },
  present: { glyph: '○', motto: 'What is' },
  future: { glyph: '☽', motto: 'What will be' },
};

const monthDay = () => new Date().toLocaleDateString([], { month: 'long', day: 'numeric' });

function summaryFor(time, { place, weather, region }) {
  const f = weather.forecast.data;
  if (time === 'past') {
    const r = weather.context?.records;
    if (r?.hottest && r?.coldest) {
      return `On ${monthDay()}, the warmest on record here was ${round(r.hottest.value)}° in ${r.hottest.year} and the coldest night ${round(
        r.coldest.value
      )}° in ${r.coldest.year}.`;
    }
    return `Every day in ${place.name} since 1940: records, big events, the climate trend and your own dates.`;
  }
  if (time === 'present') {
    if (region && region.settled === false) return `Reading the land around ${place.name}…`;
    const top = region?.top?.map((h) => h.label.toLowerCase()) ?? [];
    return `${region?.label ?? place.name}${top.length ? `. Watching for ${top.slice(0, 3).join(', ')}.` : '.'}`;
  }
  if (f?.daily?.time?.length > 1) {
    const d = f.daily;
    const rain = d.precipitation_probability_max?.[1];
    return `Tomorrow: high ${round(d.temperature_2m_max[1])}°, low ${round(d.temperature_2m_min[1])}°${
      Number.isFinite(rain) ? `, ${rain}% chance of rain` : ''
    }. Then 16 days ahead and the season beyond.`;
  }
  return 'The next hours, the next two weeks and the season ahead.';
}

const TITLES = {
  past: (p) => `The past in ${p.name}`,
  present: (p) => `Right now in ${p.name}`,
  future: (p) => `What’s coming to ${p.name}`,
};

/** The band at the top of each time page, in that page's color. */
export default function TimeHeader({ time, place, weather, region, compact = false }) {
  const t = TIMES[time];
  if (!t) return null;
  return (
    <header className={`time-header time-header-${time}${compact ? ' is-compact' : ''}`}>
      <span className="time-header-glyph" aria-hidden="true">
        {t.glyph}
      </span>
      <div>
        <p className="time-header-motto">{t.motto}</p>
        {!compact && <h2 className="time-header-title">{TITLES[time](place)}</h2>}
        <p className="time-header-summary">{summaryFor(time, { place, weather, region })}</p>
      </div>
    </header>
  );
}
