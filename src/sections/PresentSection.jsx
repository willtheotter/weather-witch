import { lazy, Suspense, useEffect, useState } from 'react';
import OfflineNote from '../components/OfflineNote.jsx';
import { UNIT_SYSTEMS } from '../config.js';
import { compass, formatClock, round } from '../utils/format.js';
import { moonPhase } from '../utils/moon.js';
import { precipDigits } from '../lib/units.js';
import { ErrorNote, Loading } from '../components/Status.jsx';
import RainNowcast from '../components/RainNowcast.jsx';
import DaylightArc from '../components/DaylightArc.jsx';
import { daylight, uvLevel } from '../lib/daylight.js';
import { localClock } from '../lib/time.js';
import { readingLine } from '../lib/reading.js';
import SinceLastVisit from '../components/SinceLastVisit.jsx';
import { t } from '../i18n/i18n.js';

// Below the fold, and its own chunk: keeps the first page under budget.
const BestTimePlanner = lazy(() => import('../components/BestTimePlanner.jsx'));
const WitchAlmanacCard = lazy(() => import('../components/WitchAlmanacCard.jsx'));
const NotificationToggle = lazy(() => import('../components/NotificationToggle.jsx'));

// The astronomy library loads only when this section appears.

function Reading({ term, value, note, tone }) {
  return (
    <div className="reading">
      <dt>{term}</dt>
      <dd className={tone ? `tone-${tone}` : undefined}>
        {value}
        {note && <small>{note}</small>}
      </dd>
    </div>
  );
}

/** The place's clock, ticking each minute. */
function LocalTime({ offsetSeconds }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(id);
  }, []);
  return localClock(offsetSeconds, now);
}

/** Where to go next: a line from the past and one from the future. */
function TimeLinks({ forecast, weather, units, onNavigate }) {
  const d = forecast.daily;
  const u = UNIT_SYSTEMS[units];
  const hottest = weather.context?.records?.hottest;
  return (
    <nav className="time-links" aria-label={t('Past and future')}>
      <button type="button" className="time-link time-link-past" onClick={() => onNavigate('past')}>
        <span className="time-link-label">{t('Past weather')}</span>
        <span className="time-link-note">
          {hottest ? t('Record high for today: {value} in {year}', { value: `${round(hottest.value)}${u.temp}`, year: hottest.year }) : t('Records, big events and every day since 1940')}
        </span>
        <span className="time-link-arrow" aria-hidden="true">
          →
        </span>
      </button>
      <button type="button" className="time-link time-link-future" onClick={() => onNavigate('forecast')}>
        <span className="time-link-label">{t('Forecast')}</span>
        <span className="time-link-note">
          {d.time.length > 1
            ? t('Tomorrow: high {high}°, low {low}°', { high: round(d.temperature_2m_max[1]), low: round(d.temperature_2m_min[1]) })
            : t('Hourly, the next two weeks and the season')}
        </span>
        <span className="time-link-arrow" aria-hidden="true">
          →
        </span>
      </button>
    </nav>
  );
}

/**
 * Now: the current weather, readable in seconds. Alerts are pinned above the
 * hero (see AlertsBanner in App); then rain in the next hours, what changed
 * since the last visit, right now, today at a glance, and the way to the
 * past and the future. Hourly detail lives on Future, history on Past.
 */
export default function PresentSection({ place, units, weather, saved, onNavigate, notifications, onNotifications, refresh }) {
  const { forecast, alerts, signals } = weather;
  const u = UNIT_SYSTEMS[units];

  if (forecast.error) return <ErrorNote error={forecast.error} what="current weather" />;
  if (!forecast.data) return <Loading>{t('Reading the sky over {place}…', { place: place.name })}</Loading>;

  const { current: c, daily: d } = forecast.data;
  const moon = moonPhase();
  const day = daylight(forecast.data);
  const uv = uvLevel(d.uv_index_max[0]);
  const pressure = units === 'imperial' ? `${round(c.pressure_msl * 0.02953, 2)} inHg` : `${round(c.pressure_msl)} hPa`;

  return (
    <div className="now present">
      <OfflineNote data={forecast.data} />

      <RainNowcast place={place} units={units} refresh={refresh} />
      <SinceLastVisit place={place} forecast={forecast.data} alerts={alerts.data} />

      <section className="reading-line" aria-labelledby="reading-line-title">
        <h2 id="reading-line-title">{t('The witch’s reading')}</h2>
        <p>{readingLine({ forecast: forecast.data, signals, units })}</p>
        <button type="button" className="link-button" onClick={() => onNavigate('forecast')}>
          {t('Full reading on Future')}
        </button>
      </section>

      <section className="conditions" aria-labelledby="conditions-title">
        <h2 id="conditions-title">{t('Right now')}</h2>
        <dl className="readings">
          <Reading term={t('Local time')} value={<LocalTime offsetSeconds={forecast.data.utc_offset_seconds} />} note={place.name} />
          <Reading
            term={t('Wind')}
            value={`${round(c.wind_speed_10m)} ${u.wind} ${compass(c.wind_direction_10m)}`}
            note={t('Gusts to {n} {unit}', { n: round(c.wind_gusts_10m), unit: u.wind })}
          />
          <Reading term={t('Humidity')} value={`${round(c.relative_humidity_2m)}%`} note={t('Cloud cover {n}%', { n: c.cloud_cover })} />
          <Reading term={t('Pressure')} value={pressure} />
          <Reading term={t('Moon')} value={t(moon.label)} note={t('{n}% lit', { n: moon.illumination })} />
        </dl>
      </section>

      <section className="today-glance" aria-labelledby="today-title">
        <h2 id="today-title">{t('Today at a glance')}</h2>
        <dl className="readings">
          <Reading term={t('High and low')} value={`${round(d.temperature_2m_max[0])}° / ${round(d.temperature_2m_min[0])}°`} />
          <Reading
            term={t('Rain')}
            value={t('{n}% chance', { n: d.precipitation_probability_max[0] ?? 0 })}
            note={t('{amount} {unit} expected', { amount: round(d.precipitation_sum[0], precipDigits(units)), unit: u.precip })}
          />
          <Reading term={t('Strongest gust')} value={`${round(d.wind_gusts_10m_max[0])} ${u.wind}`} />
          <Reading term={t('UV index')} value={round(d.uv_index_max[0])} note={uv ? t('{level}, today’s peak', { level: t(uv.label) }) : t('Today’s peak')} tone={uv && `uv-${uv.tone}`} />
        </dl>
        {day ? (
          <DaylightArc day={day} />
        ) : (
          <p className="almanac">
            {t('Sunrise {rise}, sunset {set}.', { rise: formatClock(d.sunrise[0]), set: formatClock(d.sunset[0]) })}
          </p>
        )}
      </section>

      <Suspense fallback={null}>
        <BestTimePlanner forecast={forecast.data} units={units} />
        <WitchAlmanacCard place={place} forecast={forecast.data} />
      </Suspense>

      <TimeLinks forecast={forecast.data} weather={weather} units={units} onNavigate={onNavigate} />

      <Suspense fallback={null}>
        <NotificationToggle enabled={notifications} onChange={onNotifications} place={place} savedPlaces={saved?.places ?? []} />
      </Suspense>
    </div>
  );
}
