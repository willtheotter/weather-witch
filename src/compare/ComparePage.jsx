// /compare?a=…&b=…: two places side by side — now, the next 24 hours on one
// chart, and the coming week. One Open-Meteo request covers both places.
import { useEffect, useMemo, useState } from 'react';
import Chart from '../components/charts/Chart.jsx';
import { om, OM_URL, searchPlaces } from '../data/providers/openMeteo';
import { UNIT_SYSTEMS } from '../config.js';
import { friendlyError } from '../api/errors.js';
import { describeWeather } from '../utils/weatherCodes.js';
import { compareHref, compareRows, headline, parsePlaceParam } from './compareUrl.js';
import './compare.css';

const COLORS = { a: '#f2b880', b: '#8fd3c1' };
const DEFAULT_A = '34.0522,-118.2437,Los Angeles';
const DEFAULT_B = '37.7749,-122.4194,San Francisco';

async function resolvePlace(value) {
  const p = parsePlaceParam(value);
  if (!p) return null;
  if (!p.query) return p;
  const [found] = await searchPlaces(p.query);
  return found ?? null;
}

function loadBoth(a, b, units) {
  return om.forecast
    .get(OM_URL.forecast, {
      latitude: [a.latitude.toFixed(2), b.latitude.toFixed(2)],
      longitude: [a.longitude.toFixed(2), b.longitude.toFixed(2)],
      timezone: 'auto',
      forecast_days: 7,
      current: ['temperature_2m', 'apparent_temperature', 'weather_code', 'is_day', 'wind_gusts_10m', 'relative_humidity_2m'],
      hourly: ['temperature_2m', 'precipitation_probability'],
      daily: ['weather_code', 'temperature_2m_max', 'temperature_2m_min', 'precipitation_probability_max'],
      ...UNIT_SYSTEMS[units].params,
    })
    .then((d) => (Array.isArray(d) ? d : [d, d]));
}

// The chart draws on canvas, so it needs the theme's colors as values.
const themeColors = () => {
  const css = getComputedStyle(document.documentElement);
  const v = (name) => css.getPropertyValue(name).trim();
  return { mist: v('--mist'), line: v('--line'), night: v('--night'), moonlight: v('--moonlight') };
};

const placeClock = (ms, offsetSeconds, opts) => new Date(ms + offsetSeconds * 1000).toLocaleString('en-US', { timeZone: 'UTC', ...opts });

function NowCard({ place, data, units, color }) {
  const u = UNIT_SYSTEMS[units];
  const c = data?.current;
  const sky = c ? describeWeather(c.weather_code, c.is_day === 1) : null;
  return (
    <div className="cmp-now" style={{ '--cmp': color }}>
      <h2>{place.name}</h2>
      {c ? (
        <>
          <p className="cmp-temp">
            {Math.round(c.temperature_2m)}
            {u.temp}
          </p>
          <p>
            {sky.label}. Feels like {Math.round(c.apparent_temperature)}°.
          </p>
          <p className="cmp-detail">
            Humidity {Math.round(c.relative_humidity_2m)}%, gusts {Math.round(c.wind_gusts_10m)} {u.wind}
          </p>
          <p className="cmp-detail">Local time {placeClock(Date.now(), data.utc_offset_seconds ?? 0, { hour: 'numeric', minute: '2-digit' })}</p>
        </>
      ) : (
        <p className="status">Reading the sky…</p>
      )}
    </div>
  );
}

export default function ComparePage() {
  const params = new URLSearchParams(window.location.search);
  const units = params.get('units') === 'metric' ? 'metric' : 'imperial';
  const [places, setPlaces] = useState(null);
  const [state, setState] = useState({ loading: true });

  useEffect(() => {
    let live = true;
    Promise.all([resolvePlace(params.get('a') || DEFAULT_A), resolvePlace(params.get('b') || DEFAULT_B)]).then(
      ([a, b]) => {
        if (!live) return;
        if (!a || !b) return setState({ error: new Error(`Couldn’t find ${!a ? params.get('a') : params.get('b')}`) });
        setPlaces({ a, b });
        // Canonical link: names looked up become coordinates, so the link always opens the same places.
        window.history.replaceState(null, '', compareHref(a, b, units));
        document.title = `${a.name} vs ${b.name} · Weather Witch`;
        return loadBoth(a, b, units).then(
          (data) => live && setState({ data }),
          (error) => live && setState({ error })
        );
      },
      (error) => live && setState({ error })
    );
    return () => {
      live = false;
    };
    // The page reads its URL once; links to other pairs load a new page.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [A, B] = state.data ?? [];
  const rows = useMemo(() => (A && B ? compareRows(A, B) : { hours: [], days: [] }), [A, B]);
  const colors = useMemo(themeColors, []);
  const u = UNIT_SYSTEMS[units];
  const other = units === 'metric' ? 'imperial' : 'metric';

  return (
    <main id="main" className="compare-page">
      <header className="cmp-header">
        <a href="/" className="cmp-home">
          <span aria-hidden="true">☾</span> Weather Witch
        </a>
        {places && (
          <nav aria-label="Compare options" className="cmp-actions">
            <a href={compareHref(places.b, places.a, units)}>Swap</a>
            <a href={compareHref(places.a, places.b, other)}>{other === 'metric' ? 'Show °C' : 'Show °F'}</a>
          </nav>
        )}
      </header>
      <h1>{places ? `${places.a.name} and ${places.b.name}` : 'Compare places'}</h1>
      {state.error && <p className="status status-error">{friendlyError(state.error)}.</p>}
      {places && (
        <>
          <p className="history-lead" aria-live="polite">
            {headline(places.a.name, places.b.name, A, B, u.temp) ?? ' '}
          </p>
          <div className="cmp-pair">
            <NowCard place={places.a} data={A} units={units} color={COLORS.a} />
            <NowCard place={places.b} data={B} units={units} color={COLORS.b} />
          </div>

          {rows.hours.length > 0 && (
            <section aria-labelledby="cmp-hours">
              <h2 id="cmp-hours">Next 24 hours</h2>
              <Chart
                title={`Temperature over the next 24 hours in ${places.a.name} and ${places.b.name}`}
                rows={rows.hours}
                height={220}
                colors={colors}
                x={{
                  key: 't',
                  type: 'time',
                  label: `Time (${places.a.name})`,
                  tick: (t) => placeClock(t, A.utc_offset_seconds ?? 0, { hour: 'numeric' }),
                  format: (r) => placeClock(r.t, A.utc_offset_seconds ?? 0, { weekday: 'short', hour: 'numeric' }),
                }}
                y={{ unit: u.temp }}
                series={[
                  { key: 'a', label: places.a.name, type: 'line', color: COLORS.a, width: 2.5, format: (v) => `${Math.round(v)}${u.temp}` },
                  { key: 'b', label: places.b.name, type: 'line', color: COLORS.b, width: 2.5, dash: [6, 4], format: (v) => `${Math.round(v)}${u.temp}` },
                ]}
              />
              <p className="aside">
                Times are {places.a.name}’s. {places.b.name} is drawn dashed.
              </p>
            </section>
          )}

          {rows.days.length > 0 && (
            <section aria-labelledby="cmp-week">
              <h2 id="cmp-week">The week</h2>
              <div className="cmp-table-wrap">
                <table className="cmp-table">
                  <thead>
                    <tr>
                      <th scope="col">Day</th>
                      <th scope="col">{places.a.name}</th>
                      <th scope="col">{places.b.name}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.days.map((d, i) => (
                      <tr key={i}>
                        <th scope="row">{i === 0 ? 'Today' : new Date(`${d.a.date}T12:00:00Z`).toLocaleDateString('en-US', { timeZone: 'UTC', weekday: 'short', month: 'short', day: 'numeric' })}</th>
                        {[d.a, d.b].map((x, k) => (
                          <td key={k}>
                            <span aria-hidden="true">{describeWeather(x.code).glyph}</span> {x.high}° / {x.low}°
                            <span className="cmp-rain">{x.rain === null ? '' : `${x.rain}% rain`}</span>
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
          <p className="aside">
            Forecasts from <a href="https://open-meteo.com/">Open-Meteo</a>. Change the places in the address: <code>/compare?a=Denver&amp;b=34.05,-118.24,Los Angeles</code>.
          </p>
        </>
      )}
    </main>
  );
}
