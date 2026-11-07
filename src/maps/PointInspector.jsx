import { Area, AreaChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { getElevation } from '../api/elevation.js';
import { getAlertsAtPoint } from '../api/alerts.js';
import {
  droughtAt,
  getLayerValue,
  getPointConditions,
  modeledAir,
  nearestFire,
  nearestGauge,
  nearestReservoir,
  nearestSnowSite,
  quakesNear,
} from '../api/point.js';
import { aqiLevel } from '../api/air.js';
import { snowLevel } from '../api/water.js';
import { DROUGHT_LEVELS } from '../api/drought.js';
import { FLOW_CLASSES, formatFlow, storageLevel } from '../api/water.js';
import { useAsync } from '../hooks/useAsync.js';
import { UNIT_SYSTEMS } from '../config.js';
import { compass, round } from '../utils/format.js';

const FLOW_LABEL = Object.fromEntries(FLOW_CLASSES.map((c) => [c.id, c.label.toLowerCase()]));

const hourTick = (iso) => {
  const h = Number(String(iso).slice(11, 13));
  return Number.isFinite(h) ? `${h % 12 || 12}${h < 12 ? 'a' : 'p'}` : '';
};

const distance = (km, imperial) => (imperial ? `${Math.round(km * 0.621)} mi` : `${Math.round(km)} km`);

function Row({ label, children }) {
  return (
    <div className="inspector-row">
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

/** Everything known about one clicked spot. */
const UV = [[11, 'extreme'], [8, 'very high'], [6, 'high'], [3, 'moderate'], [0, 'low']];
const uvLabel = (v) => UV.find(([min]) => v >= min)?.[1];
const clock = (iso) => {
  const [h, m] = String(iso).slice(11, 16).split(':').map(Number);
  return Number.isFinite(h) ? `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}` : '';
};
const ago = (ms) => {
  const hours = Math.round((Date.now() - ms) / 3.6e6);
  return hours < 48 ? `${Math.max(hours, 1)} hr ago` : `${Math.round(hours / 24)} days ago`;
};

export default function PointInspector({ probe, units, imperial, colors, onClear, layer, oceanVar, onSelect }) {
  const deps = [probe.lat, probe.lon];
  const elevation = useAsync(() => getElevation(probe.lat, probe.lon), deps);
  const conditions = useAsync(() => getPointConditions(probe.lat, probe.lon, units), [...deps, units]);
  const alerts = useAsync(() => getAlertsAtPoint(probe.lat, probe.lon).catch(() => []), deps);
  const drought = useAsync(() => droughtAt(probe.lat, probe.lon).catch(() => null), deps);
  const fire = useAsync(() => nearestFire(probe.lat, probe.lon).catch(() => null), deps);
  const gauge = useAsync(() => nearestGauge(probe.lat, probe.lon).catch(() => null), deps);
  const reservoir = useAsync(() => nearestReservoir(probe.lat, probe.lon).catch(() => null), deps);
  const snowSite = useAsync(() => nearestSnowSite(probe.lat, probe.lon).catch(() => null), deps);
  const quakes = useAsync(() => quakesNear(probe.lat, probe.lon).catch(() => null), deps);
  const air = useAsync(() => modeledAir(probe.lat, probe.lon).catch(() => null), deps);
  const layerValue = useAsync(
    () => getLayerValue(layer, probe.lat, probe.lon, { units, imperial, oceanVar }).catch(() => null),
    [...deps, layer, oceanVar, units]
  );

  const unit = UNIT_SYSTEMS[units];
  const now = conditions.data?.current;
  const today = conditions.data?.daily;
  const hourly = conditions.data?.hourly;
  const chart = (hourly?.time ?? []).map((time, i) => ({
    time,
    temp: hourly.temperature_2m?.[i],
    rain: hourly.precipitation_probability?.[i],
  }));
  const tick = { fill: colors.mist, fontSize: 11 };

  const elevationText =
    elevation.loading
      ? 'Looking up…'
      : elevation.data === null || elevation.data === undefined
        ? 'Open water or unavailable'
        : `${Math.round(imperial ? elevation.data * 3.28084 : elevation.data).toLocaleString()} ${imperial ? 'ft' : 'm'}`;

  return (
    <section className="inspector" aria-label="Details for the clicked point">
      <header className="inspector-head">
        <h3>
          {Math.abs(probe.lat).toFixed(3)}°{probe.lat >= 0 ? 'N' : 'S'}, {Math.abs(probe.lon).toFixed(3)}°{probe.lon >= 0 ? 'E' : 'W'}
        </h3>
        <button type="button" onClick={onClear}>
          Clear point
        </button>
      </header>

      <dl className="inspector-grid">
        {layerValue.data && (
          <Row label={layerValue.data.label}>
            <strong>{layerValue.data.value}</strong>
          </Row>
        )}
        <Row label="Elevation">{elevationText}</Row>
        <Row label="Now">
          {conditions.loading && 'Loading…'}
          {conditions.error && 'Unavailable'}
          {now &&
            `${round(now.temperature_2m)}°, ${round(now.relative_humidity_2m)}% humidity, wind ${compass(now.wind_direction_10m)} ${round(
              now.wind_speed_10m
            )} ${unit.wind}${now.wind_gusts_10m > now.wind_speed_10m + 5 ? ` gusting ${round(now.wind_gusts_10m)}` : ''}`}
        </Row>
        {today && Number.isFinite(today.temperature_2m_max?.[0]) && (
          <Row label="Today">
            High {round(today.temperature_2m_max[0])}°, low {round(today.temperature_2m_min[0])}°
            {Number.isFinite(today.precipitation_probability_max?.[0]) && `, ${today.precipitation_probability_max[0]}% chance of rain`}
          </Row>
        )}
        {now && Number.isFinite(now.apparent_temperature) && Math.abs(now.apparent_temperature - now.temperature_2m) >= 3 && (
          <Row label="Feels like">{round(now.apparent_temperature)}°</Row>
        )}
        {today && Number.isFinite(today.uv_index_max?.[0]) && (
          <Row label="UV index">
            {round(today.uv_index_max[0])} today ({uvLabel(today.uv_index_max[0])})
          </Row>
        )}
        {today?.sunrise?.[0] && (
          <Row label="Sun">
            Rises {clock(today.sunrise[0])}, sets {clock(today.sunset[0])}
          </Row>
        )}
        {air.data && (
          <Row label="Air quality">
            <span style={{ color: aqiLevel(air.data.aqi).color === '#ffff00' ? undefined : aqiLevel(air.data.aqi).color }}>
              AQI {round(air.data.aqi)}
            </span>{' '}
            ({aqiLevel(air.data.aqi).label.toLowerCase()}, modeled)
          </Row>
        )}
        {drought.data !== null && drought.data !== undefined && (
          <Row label="Drought">{drought.data < 0 ? 'None' : DROUGHT_LEVELS[drought.data]?.label}</Row>
        )}
        {fire.data && (
          <Row label="Nearest fire">
            {fire.data.name}, {distance(fire.data.distanceKm, imperial)} away
            {fire.data.acres ? `, ${Math.round(fire.data.acres).toLocaleString()} acres` : ''}
          </Row>
        )}
        {reservoir.data && (
          <Row label="Nearest reservoir">
            <button type="button" className="link-button" onClick={() => onSelect?.({ kind: 'reservoir', item: reservoir.data })}>
              {reservoir.data.name}
            </button>
            , {distance(reservoir.data.distanceKm, imperial)} away:{' '}
            <strong style={{ color: storageLevel(reservoir.data.percentFull).color }}>{Math.round(reservoir.data.percentFull)}% full</strong>
          </Row>
        )}
        {snowSite.data && snowSite.data.sweIn > 0 && (
          <Row label="Nearest snow site">
            {snowSite.data.name}: {imperial ? `${snowSite.data.sweIn.toFixed(1)} in` : `${Math.round(snowSite.data.sweIn * 25.4)} mm`} of
            snow water
            {snowSite.data.percentOfMedian !== null && (
              <>
                , <span style={{ color: snowLevel(snowSite.data.percentOfMedian).color }}>{Math.round(snowSite.data.percentOfMedian)}% of normal</span>
              </>
            )}
          </Row>
        )}
        {quakes.data && (
          <Row label="Earthquakes nearby">
            {quakes.data.count === 0
              ? `None within ${imperial ? '190 mi' : '300 km'} this week`
              : `${quakes.data.count} this week within ${imperial ? '190 mi' : '300 km'}; strongest M${quakes.data.strongest.mag.toFixed(1)}, ${distance(
                  quakes.data.strongest.distanceKm,
                  imperial
                )} away, ${ago(quakes.data.strongest.time)}`}
          </Row>
        )}
        {gauge.data && (
          <Row label="Nearest river gauge">
            {gauge.data.name}: {formatFlow(gauge.data.flow, imperial)}, {FLOW_LABEL[gauge.data.status] ?? 'no history for today'}
          </Row>
        )}
      </dl>

      {chart.length > 1 && (
        <div className="inspector-chart">
          <ResponsiveContainer width="100%" height={120}>
            <AreaChart data={chart} margin={{ top: 6, right: 4, bottom: 0, left: -24 }}>
              <XAxis dataKey="time" tick={tick} stroke={colors.line} tickFormatter={hourTick} minTickGap={24} />
              <YAxis yAxisId="t" tick={tick} stroke={colors.line} domain={['auto', 'auto']} unit="°" />
              <YAxis yAxisId="p" hide domain={[0, 100]} />
              <Tooltip
                contentStyle={{ background: colors.surface, border: `1px solid ${colors.line}`, color: colors.moonlight }}
                labelFormatter={hourTick}
                formatter={(v, name) => (name === 'temp' ? [`${round(v)}°`, 'Temperature'] : [`${v}%`, 'Chance of rain'])}
              />
              <Area yAxisId="p" dataKey="rain" stroke="none" fill={colors.mist} fillOpacity={0.25} isAnimationActive={false} />
              <Area yAxisId="t" dataKey="temp" stroke={colors.ember} fill={colors.ember} fillOpacity={0.15} isAnimationActive={false} />
            </AreaChart>
          </ResponsiveContainer>
          <p className="aside">Next 24 hours: temperature, with the chance of rain shaded behind it.</p>
        </div>
      )}

      {(alerts.data ?? []).length > 0 && (
        <div className="inspector-alerts">
          {alerts.data.map((a) => (
            <details key={a.id ?? a.headline}>
              <summary>
                <strong>{a.event}</strong>
                {a.ends || a.expires
                  ? ` until ${new Date(a.ends ?? a.expires).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' })}`
                  : ''}
              </summary>
              {a.headline && <p>{a.headline}</p>}
              {a.description && <p className="alert-text">{a.description}</p>}
              {a.instruction && <p className="alert-text">{a.instruction}</p>}
              {a.senderName && <p className="aside">Issued by {a.senderName}.</p>}
            </details>
          ))}
        </div>
      )}
    </section>
  );
}
