import { useMemo } from 'react';
import { Bar, BarChart, CartesianGrid, Cell, Line, LineChart, ReferenceArea, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { getAirDetail, getAirHistory } from '../../api/environment.js';
import { getPollen } from '../../data/providers/pollen';
import { aqiLevel, getAirSensors } from '../../api/air.js';
import { useAsync } from '../../hooks/useAsync.js';
import { AQI_BANDS, aqiBand, aqiSummary, dailyMaxAqi, pollutantToday, uvWindow } from '../../lib/environment.js';
import AqiScale from '../../components/environment/AqiScale.jsx';
import { haversineKm } from '../../lib/geo.js';
import { dayName, formatClock, round, shortDate } from '../../utils/format.js';
import { ErrorNote, Loading } from '../../components/Status.jsx';
import TimeBlock from '../../components/environment/TimeBlock.jsx';

const tipStyle = (colors) => ({ background: colors.surface, border: `1px solid ${colors.line}`, color: colors.moonlight });

/** Measured AQI at the closest ground monitors (US). */
function Monitors({ place, region, onOpenMap, units }) {
  const lat = place.latitude;
  const lon = place.longitude;
  const sensors = useAsync(
    () => (region?.coverage.airMonitors ? getAirSensors({ south: lat - 0.6, north: lat + 0.6, west: lon - 0.8, east: lon + 0.8 }).catch(() => null) : Promise.resolve(null)),
    [lat, lon, region?.coverage.airMonitors]
  );
  if (!region?.coverage.airMonitors) return null;
  const list = (sensors.data?.sensors ?? [])
    .map((s) => ({ ...s, km: haversineKm(lat, lon, s.latitude, s.longitude) }))
    .sort((a, b) => a.km - b.km)
    .slice(0, 5);
  const dist = (km) => (units === 'imperial' ? `${Math.round(km * 0.621)} mi` : `${Math.round(km)} km`);
  return (
    <>
      <h4>Measured at monitors nearby</h4>
      {sensors.loading && <p className="status">Checking the nearest monitors…</p>}
      {sensors.data && !list.length && <p className="aside">No air monitors reported nearby in the last few hours.</p>}
      {list.length > 0 && (
        <ul className="event-list">
          {list.map((s) => {
            const level = aqiLevel(s.aqi);
            return (
              <li key={s.id}>
                <span className="event-mag" style={{ '--dot': level.color === '#ffff00' ? '#c9b400' : level.color }}>
                  {Math.round(s.aqi)}
                </span>
                <span className="event-name">{s.name}</span>
                <span className="aside">
                  {level.label}, from {s.parameter}, {dist(s.km)} away
                </span>
              </li>
            );
          })}
        </ul>
      )}
      {onOpenMap && (
        <p className="aside">
          Ground measurements from EPA AirNow.{' '}
          <button type="button" className="link-button" onClick={() => onOpenMap('air')}>
            See every monitor on the map
          </button>
        </p>
      )}
    </>
  );
}

/** The last 90 days: one bar per day, colored by its worst AQI. */
function AirHistory({ place, colors }) {
  const history = useAsync(() => getAirHistory(place), [place.latitude, place.longitude]);
  const today = history.data ? new Date(Date.now() + history.data.utc_offset_seconds * 1000).toISOString().slice(0, 10) : null;
  const days = useMemo(() => (history.data ? dailyMaxAqi(history.data.hourly, today) : []), [history.data, today]);
  const summary = aqiSummary(days);
  const tick = { fill: colors.mist, fontSize: 12 };
  if (history.loading) return <Loading>Looking back over 90 days of air…</Loading>;
  if (history.error || !summary) return <p className="aside">Air quality history is unavailable right now.</p>;
  return (
    <>
      <p className="history-lead">
        In the last {summary.days} days: {summary.good} good, {summary.moderate} moderate and {summary.unhealthy} unhealthy{' '}
        {summary.unhealthy === 1 ? 'day' : 'days'}. The worst was {shortDate(summary.worst.date)} at AQI {round(summary.worst.aqi)} (
        {aqiBand(summary.worst.aqi).label.toLowerCase()}).
      </p>
      <div className="chart">
        <ResponsiveContainer width="100%" height={180}>
          <BarChart data={days} margin={{ top: 8, right: 8, bottom: 0, left: -12 }}>
            <CartesianGrid stroke={colors.line} vertical={false} />
            <XAxis dataKey="date" tick={tick} stroke={colors.line} tickFormatter={shortDate} minTickGap={40} />
            <YAxis tick={tick} stroke={colors.line} />
            <Tooltip contentStyle={tipStyle(colors)} labelFormatter={shortDate} formatter={(v) => [round(v), 'Worst AQI']} />
            <Bar dataKey="aqi" isAnimationActive={false}>
              {days.map((d) => (
                <Cell key={d.date} fill={aqiBand(d.aqi).color} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
      <p className="aside">Each day’s worst hour, modeled by the Copernicus Atmosphere Monitoring Service.</p>
    </>
  );
}

export default function AirView({ place, colors, region, onOpenMap, units }) {
  const air = useAsync(() => getAirDetail(place), [place.latitude, place.longitude]);
  if (air.error) return <ErrorNote error={air.error} what="air quality" />;
  if (!air.data) return <Loading>Sampling the air…</Loading>;

  const h = air.data.hourly;
  const today = h.time[0].slice(0, 10);
  const pollutants = pollutantToday(h, today);
    const uv = uvWindow(h, today);
  const rows = h.time.map((t, i) => ({ t, aqi: h.us_aqi[i] }));
  const tick = { fill: colors.mist, fontSize: 12 };
  const nowIndex = Math.max(0, h.time.findIndex((t) => t >= new Date(Date.now() + air.data.utc_offset_seconds * 1000).toISOString().slice(0, 13)));
  const nowAqi = h.us_aqi[nowIndex];

  return (
    <div className="air">
      <TimeBlock time="present" title="The air right now">
        {Number.isFinite(nowAqi) && (
          <p className="history-lead">
            Air quality index {round(nowAqi)}: {aqiBand(nowAqi).label.toLowerCase()}.
          </p>
        )}
        <AqiScale aqi={nowAqi} />
        <h4>What’s in the air today</h4>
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
        <Monitors place={place} region={region} onOpenMap={onOpenMap} units={units} />
      </TimeBlock>

      <TimeBlock time="future" title="The next five days">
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
                contentStyle={tipStyle(colors)}
                labelFormatter={(t) => `${dayName(t.slice(0, 10))} ${shortDate(t.slice(0, 10))}, ${formatClock(t)}`}
                formatter={(v) => [round(v), 'US AQI']}
              />
              <Line dataKey="aqi" stroke={colors.ember} dot={false} strokeWidth={2} isAnimationActive={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
        <p className="aside">Shading marks the good, moderate, sensitive-groups and unhealthy bands of the US Air Quality Index.</p>
        {uv && (
          <p>
            <strong>Sun:</strong> UV reaches {round(uv.peak)} today and stays at 6 or higher from {formatClock(uv.start)} to {formatClock(uv.end)}, when
            skin can burn quickly.
          </p>
        )}
        <h4>Pollen</h4>
        <PollenToday place={place} date={today} />
      </TimeBlock>

      <TimeBlock time="past" title="The last 90 days">
        <AirHistory place={place} colors={colors} />
      </TimeBlock>
    </div>
  );
}

/** Today's pollen where a source covers this place; a plain note where none does. */
function PollenToday({ place, date }) {
  const pollen = useAsync(() => getPollen(place, date), [place.latitude, place.longitude, date]);
  if (pollen.error) return <ErrorNote error={pollen.error} what="pollen" />;
  if (!pollen.data) return <p className="aside">Checking pollen…</p>;
  const p = pollen.data;
  if (p.status === 'unavailable') return <p className="aside">{p.message}</p>;
  if (p.status === 'none') return <p>No pollen in the air today.</p>;
  return (
    <ul className="legend">
      {p.types.map((t) => (
        <li key={t.id}>
          {t.name}: {t.level} ({round(t.peak)} grains/m³)
        </li>
      ))}
    </ul>
  );
}
