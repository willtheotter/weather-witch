import { CartesianGrid, Line, LineChart, ReferenceArea, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { getAirDetail, POLLEN_VARIABLES } from '../../api/environment.js';
import { useAsync } from '../../hooks/useAsync.js';
import { AQI_BANDS, pollenLevel, pollenToday, pollutantToday, uvWindow } from '../../lib/environment.js';
import { dayName, formatClock, round, shortDate } from '../../utils/format.js';
import { ErrorNote, Loading } from '../../components/Status.jsx';

export default function AirView({ place, colors }) {
  const air = useAsync(() => getAirDetail(place), [place.latitude, place.longitude]);
  if (air.error) return <ErrorNote error={air.error} what="air quality" />;
  if (!air.data) return <Loading>Sampling the air…</Loading>;

  const h = air.data.hourly;
  const today = h.time[0].slice(0, 10);
  const pollutants = pollutantToday(h, today);
  const pollen = pollenToday(h, today, POLLEN_VARIABLES);
  const uv = uvWindow(h, today);
  const rows = h.time.map((t, i) => ({ t, aqi: h.us_aqi[i] }));
  const tick = { fill: colors.mist, fontSize: 12 };

  return (
    <div className="air">
      <h2>Air quality, next 5 days</h2>
      <div className="chart">
        <ResponsiveContainer width="100%" height={220}>
          <LineChart data={rows} margin={{ top: 8, right: 8, bottom: 0, left: -12 }}>
            {AQI_BANDS.slice(0, 4).map((b, i) => (
              <ReferenceArea key={b.label} y1={i === 0 ? 0 : AQI_BANDS[i - 1].max} y2={b.max} fill={b.color} fillOpacity={0.08} />
            ))}
            <CartesianGrid stroke={colors.line} vertical={false} />
            <XAxis dataKey="t" tick={tick} stroke={colors.line} tickFormatter={(t) => dayName(t.slice(0, 10))} interval={23} />
            <YAxis tick={tick} stroke={colors.line} domain={[0, (max) => Math.max(110, Math.ceil(max / 50) * 50)]} />
            <Tooltip
              contentStyle={{ background: colors.surface, border: `1px solid ${colors.line}`, color: colors.moonlight }}
              labelFormatter={(t) => `${dayName(t.slice(0, 10))} ${shortDate(t.slice(0, 10))}, ${formatClock(t)}`}
              formatter={(v) => [round(v), 'US AQI']}
            />
            <Line dataKey="aqi" stroke={colors.ember} dot={false} strokeWidth={2} isAnimationActive={false} />
          </LineChart>
        </ResponsiveContainer>
      </div>
      <p className="aside">Shading marks the good, moderate, sensitive-groups and unhealthy bands of the US Air Quality Index.</p>

      <h3>What’s in the air today</h3>
      <ul className="pollutants">
        {pollutants.map((p) => (
          <li key={p.id}>
            <div className="pollutant-head">
              <strong>{p.name}</strong>
              <span>
                {p.value === null ? 'No data' : `${round(p.value)} µg/m³`}
                {p.ratio !== null && (
                  <small className={p.ratio > 1 ? 'over' : undefined}>
                    {' '}
                    {p.ratio > 1 ? `${round(p.ratio, 1)}× the WHO guideline` : `${round(p.ratio * 100)}% of the WHO guideline`}
                  </small>
                )}
              </span>
            </div>
            {p.ratio !== null && (
              <span className="guideline-bar" aria-hidden="true">
                <span style={{ width: `${Math.min(p.ratio, 2) * 50}%` }} className={p.ratio > 1 ? 'over' : undefined} />
              </span>
            )}
            <p className="aside">
              {p.about} Guideline: {p.guideline.toLocaleString()} µg/m³, {p.averaging} average.
            </p>
          </li>
        ))}
      </ul>

      {uv && (
        <p>
          UV index reaches {round(uv.peak)} today; it’s 6 or higher from {formatClock(uv.start)} to {formatClock(uv.end)}, when
          skin can burn quickly.
        </p>
      )}

      <h3>Pollen</h3>
      {pollen.length ? (
        <ul className="legend">
          {pollen.map((p) => (
            <li key={p.id}>
              {p.name}: {pollenLevel(p.peak)} ({round(p.peak)} grains/m³)
            </li>
          ))}
        </ul>
      ) : (
        <p className="aside">Pollen forecasts are available for Europe only in this data source.</p>
      )}
      <p className="aside">Air data from the Copernicus Atmosphere Monitoring Service, about 11 km resolution in Europe and 40 km elsewhere.</p>
    </div>
  );
}
