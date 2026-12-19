import { om, OM_URL } from '../data/providers/openMeteo';
import { UNIT_SYSTEMS } from '../config.js';
import { placeKey } from '../places/useSavedPlaces.js';
import { useAsync } from '../hooks/useAsync.js';
import { describeWeather } from '../utils/weatherCodes.js';
import { round } from '../utils/format.js';
import Icon from './icons/Icon.jsx';
import { compareHref } from '../compare/compareUrl.js';

const MAX = 4;

function loadCompare(places, units) {
  return om.forecast.get(
    OM_URL.forecast,
    {
      latitude: places.map((p) => p.latitude.toFixed(2)),
      longitude: places.map((p) => p.longitude.toFixed(2)),
      timezone: 'auto',
      forecast_days: 1,
      current: ['temperature_2m', 'apparent_temperature', 'weather_code', 'is_day', 'wind_gusts_10m'],
      daily: ['temperature_2m_max', 'temperature_2m_min', 'precipitation_probability_max', 'uv_index_max'],
      ...UNIT_SYSTEMS[units].params,
    },
    { ttl: 10 * 60 * 1000 }
  ).then((d) => (Array.isArray(d) ? d : [d]));
}

/**
 * Your place next to up to three saved places: conditions now and today's
 * range, with the biggest difference called out. Tap a card to switch.
 */
export default function ComparePlaces({ place, saved, units, onPlace }) {
  const others = (saved?.places ?? []).filter((p) => placeKey(p) !== placeKey(place));
  const list = [place, ...others].slice(0, MAX);
  const key = list.map(placeKey).join('|');
  const data = useAsync(() => (list.length > 1 ? loadCompare(list, units) : Promise.resolve(null)), [key, units]);
  if (list.length < 2) return null;

  const u = UNIT_SYSTEMS[units];
  const rows = list.map((p, i) => {
    const r = data.data?.[i];
    return {
      place: p,
      now: r?.current?.temperature_2m,
      feels: r?.current?.apparent_temperature,
      sky: r ? describeWeather(r.current?.weather_code, r.current?.is_day === 1) : null,
      gust: r?.current?.wind_gusts_10m,
      high: r?.daily?.temperature_2m_max?.[0],
      low: r?.daily?.temperature_2m_min?.[0],
      rain: r?.daily?.precipitation_probability_max?.[0],
      uv: r?.daily?.uv_index_max?.[0],
    };
  });
  const highs = rows.filter((r) => Number.isFinite(r.high));
  const warmest = highs.reduce((a, r) => (!a || r.high > a.high ? r : a), null);
  const coolest = highs.reduce((a, r) => (!a || r.high < a.high ? r : a), null);
  const gap = warmest && coolest ? warmest.high - coolest.high : 0;

  return (
    <section className="compare" aria-label="Compare places">
      <h2>Your places side by side</h2>
      {data.loading && <p className="status">Checking every place at once…</p>}
      {gap >= 3 && (
        <p className="history-lead">
          {warmest.place.name} will run about {round(gap)}° warmer than {coolest.place.name} today.
        </p>
      )}
      <ul className="compare-cards">
        {rows.map((r, i) => (
          <li key={placeKey(r.place)}>
            <button type="button" className={`compare-card${i === 0 ? ' is-current' : ''}`} onClick={() => i > 0 && onPlace(r.place)} aria-current={i === 0 ? 'true' : undefined}>
              <span className="compare-name">
                {r.place.name}
                {i === 0 && <small> (here)</small>}
              </span>
              <span className="compare-now">
                {r.sky && <Icon name={r.sky.icon} />} {Number.isFinite(r.now) ? `${round(r.now)}${u.temp}` : '…'}
              </span>
              <span className="compare-detail">
                {Number.isFinite(r.high) ? `High ${round(r.high)}°, low ${round(r.low)}°` : ''}
              </span>
              <span className="compare-detail">
                {Number.isFinite(r.rain) ? `${r.rain}% rain` : ''}
                {Number.isFinite(r.gust) ? `, gusts ${round(r.gust)} ${u.wind}` : ''}
                {Number.isFinite(r.uv) ? `, UV ${round(r.uv)}` : ''}
              </span>
            </button>
          </li>
        ))}
      </ul>
      <p>
        <a href={compareHref(place, others[0], units)}>
          Compare {place.name} and {others[0].name} hour by hour and through the week
        </a>
      </p>
      <p className="aside">Your first {MAX - 1} saved places. Save more with “Save place” next to the place name.</p>
    </section>
  );
}
