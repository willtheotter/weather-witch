import { round } from '../utils/format.js';
import { language, t } from '../i18n/i18n.js';

const TIMES = {
  past: { glyph: '☾', motto: 'What was' },
  present: { glyph: '○', motto: 'What is' },
  future: { glyph: '☽', motto: 'What will be' },
};

const monthDay = () => new Date().toLocaleDateString(language() === 'en' ? [] : language(), { month: 'long', day: 'numeric' });

function summaryFor(time, { place, weather, region }) {
  const f = weather.forecast.data;
  if (time === 'past') {
    const r = weather.context?.records;
    if (r?.hottest && r?.coldest) {
      return t('On {date}, the warmest on record here was {hot}° in {hotYear} and the coldest night {cold}° in {coldYear}.', { date: monthDay(), hot: round(r.hottest.value), hotYear: r.hottest.year, cold: round(r.coldest.value), coldYear: r.coldest.year });
    }
    return t('Every day in {place} since 1940: records, big events, the climate trend and your own dates.', { place: place.name });
  }
  if (time === 'present') {
    if (region && region.settled === false) return t('Reading the land around {place}…', { place: place.name });
    const top = region?.top?.map((h) => h.label.toLowerCase()) ?? [];
    return `${region?.label ? t(`{area} ${region.setting}`, { area: place.admin1 ?? place.country ?? place.name }) : place.name}${top.length ? `. ${t('Watching for {list}.', { list: top.slice(0, 3).map((h) => t(h)).join(', ') })}` : '.'}`;
  }
  if (f?.daily?.time?.length > 1) {
    const d = f.daily;
    const rain = d.precipitation_probability_max?.[1];
    return t('Tomorrow: high {high}°, low {low}°{rain}. Then 16 days ahead and the season beyond.', {
      high: round(d.temperature_2m_max[1]),
      low: round(d.temperature_2m_min[1]),
      rain: Number.isFinite(rain) ? t(', {n}% chance of rain', { n: rain }) : '',
    });
  }
  return t('The next hours, the next two weeks and the season ahead.');
}

const TITLES = {
  past: (p) => t('The past in {place}', { place: p.name }),
  present: (p) => t('Right now in {place}', { place: p.name }),
  future: (p) => t('What’s coming to {place}', { place: p.name }),
};

/** The band at the top of each time page, in that page's color. */
export default function TimeHeader({ time, place, weather, region, compact = false }) {
  const tm = TIMES[time];
  if (!tm) return null;
  return (
    <header className={`time-header time-header-${time}${compact ? ' is-compact' : ''}`}>
      <span className="time-header-glyph" aria-hidden="true">
        {tm.glyph}
      </span>
      <div>
        <p className="time-header-motto">{t(tm.motto)}</p>
        {!compact && <h2 className="time-header-title">{TITLES[time](place)}</h2>}
        <p className="time-header-summary">{summaryFor(time, { place, weather, region })}</p>
      </div>
    </header>
  );
}
