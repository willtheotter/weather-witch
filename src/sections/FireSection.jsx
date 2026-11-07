import { useMemo } from 'react';
import { Bar, BarChart, CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { getActiveIncidents, getFireWeather, getSmokeForecast } from '../api/wildfire.js';
import { getFirePerimeters, describeFire } from '../api/fires.js';
import { fireYear, getFireHistory } from '../api/history.js';
import { useAsync } from '../hooks/useAsync.js';
import { UNIT_SYSTEMS } from '../config.js';
import { acresByYear, dailyFireIndex, fireDangerOutlook, fuelStatus, spreadOutlook } from '../lib/wildfire.js';
import { aqiBand } from '../lib/environment.js';
import { bearing } from '../lib/geo.js';
import { mmToUser, precipDigits } from '../lib/units.js';
import { compass, dayName, formatClock, longDate, round, shortDate } from '../utils/format.js';
import { ErrorNote, Loading } from '../components/Status.jsx';
import SantaAnaOutlook from '../components/SantaAnaOutlook.jsx';
import FireMap from './fire/FireMap.jsx';

const LEVEL_COLORS = ['#58b368', '#e9c74b', '#ef9a3c', '#e0533d', '#9b2c5a'];
const km = (n, units) => (units === 'imperial' ? `${round(n / 1.609)} mi` : `${round(n)} km`);

export default function FireSection({ place, units, weather, theme, colors }) {
  const u = UNIT_SYSTEMS[units];
  const { forecast, alerts, climate, recent } = weather;

  const fuel = useMemo(() => fuelStatus(climate.data, recent.data), [climate.data, recent.data]);
  const outlook = useMemo(() => {
    if (!forecast.data) return [];
    const redFlag = (alerts.data ?? []).some((a) => /red flag/i.test(a.event));
    return fireDangerOutlook(dailyFireIndex(forecast.data, units), fuel, { redFlag, gustUnit: u.wind, units });
  }, [forecast.data, alerts.data, fuel, units, u.wind]);

  const incidents = useAsync(() => getActiveIncidents(place), [place.latitude, place.longitude]);
  const nearest = (incidents.data ?? []).slice(0, 15);
  const fireWeather = useAsync(() => getFireWeather(nearest, units), [nearest.map((f) => f.id).join(','), units]);
  const spreads = useMemo(() => {
    const out = {};
    nearest.forEach((f, i) => {
      const s = spreadOutlook(fireWeather.data?.[i], units);
      if (s) out[f.id] = s;
    });
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fireWeather.data, units]);
  const perimeters = useAsync(() => getFirePerimeters(), []);
  const smoke = useAsync(() => getSmokeForecast(place), [place.latitude, place.longitude]);
  const history = useAsync(() => getFireHistory(place, 1.5), [place.latitude, place.longitude]);
  const burned = useMemo(
    () =>
      acresByYear(history.data?.features, place, {
        yearOf: fireYear,
        acresOf: (props) => describeFire(props).acres,
      }),
    [history.data, place]
  );

  if (forecast.error) return <ErrorNote error={forecast.error} what="fire weather" />;
  if (!forecast.data) return <Loading>Reading the fire weather…</Loading>;
  const today = outlook[0];
  const tick = { fill: colors.mist, fontSize: 12 };

  return (
    <div className="fire">
      <section className="fire-outlook" aria-label="Fire danger outlook">
        <h2>Fire danger outlook</h2>
        <p className="fire-level" style={{ '--level': LEVEL_COLORS[today.level] }}>
          <span className="fire-level-label">{today.label}</span> today in {place.name}
        </p>
        {today.reasons.length > 0 && <p className="history-lead">{today.reasons.join('; ')}.</p>}
        <ol className="danger-strip">
          {outlook.map((d, i) => (
            <li key={d.date} style={{ '--level': LEVEL_COLORS[d.level] }}>
              <span className="danger-day">{i === 0 ? 'Today' : dayName(d.date)}</span>
              <span className="danger-bar" aria-hidden="true" />
              <span className="danger-label">{d.label}</span>
              <small>
                RH {round(d.minRh)}%, gusts {round(d.maxGust)} {u.wind}
              </small>
            </li>
          ))}
        </ol>
        {fuel && (
          <p>
            {fuel.lastRainDate
              ? `Last meaningful rain (0.1 in or more): ${longDate(fuel.lastRainDate)}, ${fuel.daysSinceRain} ${fuel.daysSinceRain === 1 ? 'day' : 'days'} ago.`
              : 'No meaningful rain in the record for years.'}{' '}
            {fuel.percent30 !== null &&
              `The last 30 days brought ${round(mmToUser(fuel.last30, units), precipDigits(units))} ${u.precip}, ${round(
                fuel.percent30
              )}% of normal.`}
          </p>
        )}
        <p className="aside">
          An unofficial guide combining the Fosberg fire weather index with how long fuels have gone without rain. It
          doesn’t account for local fuel types or terrain. Official red flag warnings, fire agencies and evacuation orders
          always come first.
        </p>
      </section>

      <SantaAnaOutlook place={place} />

      <section aria-label="Active fires">
        <h2>Active fires nearby</h2>
        <FireMap place={place} theme={theme} colors={colors} incidents={nearest} spreads={spreads} perimeters={perimeters.data} />
        {incidents.loading && <p className="status">Checking active incidents…</p>}
        {incidents.error && <p className="aside">Active fire data is unavailable: {incidents.error.message}.</p>}
        {incidents.data && !nearest.length && (
          <p className="aside">No active wildfires reported within 250 km. Incident data covers the United States.</p>
        )}
        {nearest.length > 0 && (
          <ul className="fire-list">
            {nearest.map((f) => {
              const s = spreads[f.id];
              const direction = compass(bearing(place.latitude, place.longitude, f.latitude, f.longitude));
              return (
                <li key={f.id}>
                  <div className="fire-head">
                    <strong>{f.name}</strong>
                    <span className="aside">
                      {km(f.distanceKm, units)} {direction}
                      {f.county ? `, ${f.county} County` : ''}
                    </span>
                  </div>
                  <p>
                    {f.acres ? `${Math.round(f.acres).toLocaleString()} acres` : 'Size not reported'}
                    {f.contained !== null && f.contained !== undefined ? `, ${f.contained}% contained` : ''}
                    {f.discovered ? `. Started ${longDate(f.discovered.toISOString().slice(0, 10))}` : ''}
                    {f.cause ? ` (${String(f.cause).toLowerCase()})` : ''}.
                  </p>
                  {s && (
                    <p className="fire-spread">
                      {s.steady
                        ? `Next 12 hours: winds from the ${compass(s.from)} near ${round(s.speed)} ${u.wind} push it toward the ${compass(s.toward)}`
                        : 'Next 12 hours: shifting winds with no single push direction'}
                      , gusts to {round(s.maxGust)} {u.wind}, humidity as low as {round(s.minRh)}%. Fire weather {s.rating.toLowerCase()}.
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        <p className="aside">
          Arrows show where the forecast wind will push each fire, not a prediction of its edge; terrain and fuels change
          real fire spread. For evacuation information follow local officials, <a href="https://www.fire.ca.gov/incidents">CAL FIRE</a> in
          California and <a href="https://inciweb.wildfire.gov/">InciWeb</a> nationally.
        </p>
      </section>

      <section aria-label="Smoke outlook">
        <h2>Smoke and air quality, next 4 days</h2>
        {smoke.error && <p className="aside">The smoke forecast is unavailable right now.</p>}
        {smoke.data && <SmokeChart data={smoke.data} colors={colors} tick={tick} />}
      </section>

      <section aria-label="Fire history">
        <h2>Acres burned within 150 km, by year</h2>
        {history.loading && <p className="status">Adding up past fires…</p>}
        {history.error && <p className="aside">Fire history is unavailable: {history.error.message}.</p>}
        {burned.length > 0 && (
          <>
            <div className="chart">
              <ResponsiveContainer width="100%" height={220}>
                <BarChart data={burned} margin={{ top: 8, right: 8, bottom: 0, left: 8 }}>
                  <CartesianGrid stroke={colors.line} vertical={false} />
                  <XAxis dataKey="year" tick={tick} stroke={colors.line} />
                  <YAxis tick={tick} stroke={colors.line} tickFormatter={(v) => (v >= 1000 ? `${Math.round(v / 1000)}k` : v)} />
                  <Tooltip
                    contentStyle={{ background: colors.surface, border: `1px solid ${colors.line}`, color: colors.moonlight }}
                    formatter={(v, name, item) => [`${Math.round(v).toLocaleString()} acres in ${item.payload.fires} fires`, 'Burned']}
                  />
                  <Bar dataKey="acres" fill="#ff6a3d" fillOpacity={0.75} />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <p className="aside">
              From interagency perimeters, complete from 2021 with certified older fires. See every perimeter on the Past
              tab under Fires, storms, drought.
            </p>
          </>
        )}
        {history.data && !burned.length && <p className="aside">No mapped fire perimeters within 150 km.</p>}
      </section>
    </div>
  );
}

function SmokeChart({ data, colors, tick }) {
  const h = data.hourly;
  const rows = h.time.map((t, i) => ({ t, label: `${dayName(t.slice(0, 10))} ${formatClock(t)}`, pm: h.pm2_5[i], aqi: h.us_aqi[i] }));
  const peak = rows.reduce((a, b) => ((b.aqi ?? -1) > (a.aqi ?? -1) ? b : a), rows[0]);
  const band = peak.aqi !== null && peak.aqi !== undefined ? aqiBand(peak.aqi) : null;
  return (
    <>
      {band && (
        <p className="history-lead">
          Air quality peaks around {dayName(peak.t.slice(0, 10), { long: true })} {formatClock(peak.t)} at AQI {round(peak.aqi)} (
          {band.label.toLowerCase()}).
        </p>
      )}
      <div className="chart">
        <ResponsiveContainer width="100%" height={220}>
          <LineChart data={rows} margin={{ top: 8, right: 8, bottom: 0, left: -12 }}>
            <CartesianGrid stroke={colors.line} vertical={false} />
            <XAxis dataKey="t" tick={tick} stroke={colors.line} tickFormatter={(t) => `${dayName(t.slice(0, 10))}`} interval={23} />
            <YAxis tick={tick} stroke={colors.line} />
            <Tooltip
              contentStyle={{ background: colors.surface, border: `1px solid ${colors.line}`, color: colors.moonlight }}
              labelFormatter={(t) => `${dayName(t.slice(0, 10))} ${shortDate(t.slice(0, 10))}, ${formatClock(t)}`}
              formatter={(v, name) => [name === 'PM2.5' ? `${round(v)} µg/m³` : round(v), name]}
            />
            <ReferenceLine y={35} stroke="#ef9a3c" strokeDasharray="4 4" />
            <Line dataKey="pm" name="PM2.5" stroke={colors.ember} dot={false} strokeWidth={2} isAnimationActive={false} />
            <Line dataKey="aqi" name="US AQI" stroke={colors.mist} dot={false} strokeWidth={1.5} isAnimationActive={false} />
          </LineChart>
        </ResponsiveContainer>
      </div>
      <p className="aside">
        PM2.5 is the smoke-related pollutant; the dashed line at 35 µg/m³ is where it becomes unhealthy for sensitive groups.
        Modeled by the Copernicus Atmosphere Monitoring Service, which tracks large smoke plumes better than very local smoke.
      </p>
    </>
  );
}
