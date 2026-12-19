import { useMemo } from 'react';
import { getAirDetail, getAirHistory } from '../../api/environment.js';
import { getPollen, grainsLabel, pollenName } from '../../data/providers/pollen';
import { aqiLevel, getAirSensors } from '../../api/air.js';
import { useAsync } from '../../hooks/useAsync.js';
import { AQI_BANDS, aqiBand, aqiSummary, dailyMaxAqi, pollutantToday, uvWindow } from '../../lib/environment.js';
import AqiScale from '../../components/environment/AqiScale.jsx';
import { haversineKm } from '../../lib/geo.js';
import { dayName, formatClock, round, shortDate } from '../../utils/format.js';
import { ErrorNote, Loading } from '../../components/Status.jsx';
import TimeBlock from '../../components/environment/TimeBlock.jsx';
import Chart from '../../components/charts/Chart.jsx';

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
                <span className="event-mag" style={{ '--dot': level.color }}>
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
  if (history.loading) return <Loading>Looking back over 90 days of air…</Loading>;
  if (history.error || !summary) return <p className="aside">Air quality history is unavailable right now.</p>;
  return (
    <>
      <p className="history-lead">
        In the last {summary.days} days: {summary.good} good, {summary.moderate} moderate and {summary.unhealthy} unhealthy{' '}
        {summary.unhealthy === 1 ? 'day' : 'days'}. The worst was {shortDate(summary.worst.date)} at AQI {round(summary.worst.aqi)} (
        {aqiBand(summary.worst.aqi).label.toLowerCase()}).
      </p>
      <Chart
        title={`Worst air quality index each day for the last ${summary.days} days`}
        rows={days}
        height={180}
        colors={colors}
        x={{ key: 'date', label: 'Date', tick: (d) => shortDate(d.date), format: (d) => shortDate(d.date), minGap: 64 }}
        y={{ min: 0 }}
        series={[{ key: 'aqi', label: 'Worst AQI', type: 'bars', color: colors.mist, colorOf: (d) => aqiBand(d.aqi).color, format: (v) => `${round(v)} (${aqiBand(v).label.toLowerCase()})` }]}
      />
      <p className="aside">Each day’s worst hour, modeled by the Copernicus Atmosphere Monitoring Service.</p>
    </>
  );
}

export default function AirView({ place, colors, region, onOpenMap, units, airNow }) {
  const air = useAsync(() => getAirDetail(place), [place.latitude, place.longitude]);
  if (air.error) return <ErrorNote error={air.error} what="air quality" />;
  if (!air.data) return <Loading>Sampling the air…</Loading>;

  const h = air.data.hourly;
  const today = h.time[0].slice(0, 10);
  const pollutants = pollutantToday(h, today);
    const uv = uvWindow(h, today);
  const rows = h.time.map((t, i) => ({ t, aqi: h.us_aqi[i] }));
  const nowIndex = Math.max(0, h.time.findIndex((t) => t >= new Date(Date.now() + air.data.utc_offset_seconds * 1000).toISOString().slice(0, 13)));
  // The measured AirNow reading when a monitor is near (same as the chip on Now); else the model's hour.
  const measured = airNow?.data?.source === 'airnow' ? airNow.data : null;
  const nowAqi = measured ? measured.aqi : h.us_aqi[nowIndex];

  return (
    <div className="air">
      <TimeBlock time="present" title="The air right now">
        {Number.isFinite(nowAqi) && (
          <p className="history-lead">
            Air quality index {round(nowAqi)}: {aqiBand(nowAqi).label.toLowerCase()}
            {measured ? `, measured at ${measured.station ?? 'the nearest AirNow monitor'}` : ', modeled'}.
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
        <Chart
          title="Modeled US air quality index, hour by hour for the next five days"
          rows={rows}
          height={220}
          colors={colors}
          x={{ key: 't', label: 'Hour', tick: (r) => dayName(r.t.slice(0, 10)), format: (r) => `${dayName(r.t.slice(0, 10))} ${shortDate(r.t.slice(0, 10))}, ${formatClock(r.t)}`, minGap: 36, at: (r, i, all) => i > 0 && r.t.slice(0, 10) !== all[i - 1].t.slice(0, 10) }}
          y={{ min: 0, max: (hi) => Math.max(110, Math.ceil(hi / 50) * 50) }}
          series={[{ key: 'aqi', label: 'US AQI', type: 'line', color: colors.ember, width: 2, format: (v) => `${round(v)} (${aqiBand(v).label.toLowerCase()})` }]}
          refs={{ hBands: AQI_BANDS.slice(0, 4).map((b, i) => ({ from: i === 0 ? 0 : AQI_BANDS[i - 1].max, to: b.max, color: b.color, opacity: 0.1 })) }}
        />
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
          {pollenName(t.name)}: {t.level} ({grainsLabel(t.peak)})
        </li>
      ))}
    </ul>
  );
}
