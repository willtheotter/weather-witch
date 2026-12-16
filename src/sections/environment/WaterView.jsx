import { Area, AreaChart, CartesianGrid, ComposedChart, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { getLandWater, getRiver } from '../../api/environment.js';
import { FLOW_CLASSES, formatVolume, getReservoirs, getRiverGauges, storageLevel } from '../../api/water.js';
import { droughtAt, nearestSnowSite } from '../../api/point.js';
import { DROUGHT_LEVELS } from '../../api/drought.js';
import { getDroughtHistory } from '../../api/history.js';
import { useAsync } from '../../hooks/useAsync.js';
import { riverStatus, soilStatus, waterBalance } from '../../lib/environment.js';
import { haversineKm } from '../../lib/geo.js';
import { precipDigits } from '../../lib/units.js';
import { UNIT_SYSTEMS } from '../../config.js';
import { longDate, round, shortDate } from '../../utils/format.js';
import { ErrorNote, Loading } from '../../components/Status.jsx';
import TimeBlock from '../../components/environment/TimeBlock.jsx';

const tipStyle = (colors) => ({ background: colors.surface, border: `1px solid ${colors.line}`, color: colors.moonlight });

/** Reservoirs, snowpack and stream gauges near the place (US data). */
function LocalWater({ place, units, region, onOpenMap }) {
  const lat = place.latitude;
  const lon = place.longitude;
  const imperial = units === 'imperial';
  const cov = region?.coverage ?? {};
  const reservoirs = useAsync(() => (cov.reservoirs ? getReservoirs().catch(() => null) : Promise.resolve(null)), [cov.reservoirs]);
  const snow = useAsync(() => (cov.snowpack ? nearestSnowSite(lat, lon).catch(() => null) : Promise.resolve(null)), [lat, lon, cov.snowpack]);
  const gauges = useAsync(
    () => (cov.riverGauges ? getRiverGauges({ south: lat - 0.6, north: lat + 0.6, west: lon - 0.8, east: lon + 0.8 }).catch(() => null) : Promise.resolve(null)),
    [lat, lon, cov.riverGauges]
  );
  if (!cov.riverGauges) return null;

  const near = (reservoirs.data?.reservoirs ?? [])
    .map((r) => ({ ...r, km: haversineKm(lat, lon, r.latitude, r.longitude) }))
    .filter((r) => r.km <= 250)
    .sort((a, b) => b.capacity - a.capacity)
    .slice(0, 6);
  const counts = {};
  for (const g of gauges.data?.gauges ?? []) counts[g.status] = (counts[g.status] ?? 0) + 1;
  const total = gauges.data?.gauges?.length ?? 0;

  return (
    <>
      {near.length > 0 && (
        <>
          <h4>Reservoirs nearby</h4>
          <ul className="event-list">
            {near.map((r) => (
              <li key={r.id}>
                <span className="event-mag" style={{ '--dot': storageLevel(r.percentFull).color }}>
                  {Math.round(r.percentFull)}%
                </span>
                <span className="event-name">{r.name}</span>
                <span className="aside">
                  {formatVolume(r.storage, imperial)} of {formatVolume(r.capacity, imperial)}
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
      {snow.data && snow.data.sweIn > 0 && (
        <p>
          <strong>Snowpack:</strong> {snow.data.name} holds {imperial ? `${snow.data.sweIn.toFixed(1)} in` : `${Math.round(snow.data.sweIn * 25.4)} mm`} of water
          {snow.data.percentOfMedian !== null ? `, ${Math.round(snow.data.percentOfMedian)}% of normal for the date` : ''}.
        </p>
      )}
      {total > 0 && (
        <>
          <p>
            <strong>Streams:</strong> {total} gauge{total === 1 ? '' : 's'} nearby, compared with their history for today’s date:
          </p>
          <ul className="legend">
            {FLOW_CLASSES.filter((c) => counts[c.id]).map((c) => (
              <li key={c.id}>
                <span className="key-swatch" style={{ background: c.color, borderRadius: '50%' }} />
                {counts[c.id]} {c.label.toLowerCase()}
              </li>
            ))}
          </ul>
        </>
      )}
      {onOpenMap && (
        <p className="aside">
          <button type="button" className="link-button" onClick={() => onOpenMap('water')}>
            Open the Water map
          </button>{' '}
          for every reservoir, gauge and flood forecast, with their history.
        </p>
      )}
    </>
  );
}

/** County drought since 2000 (US) and this week's level. */
function DroughtPast({ place, region, colors }) {
  const us = region?.coverage.droughtMonitor;
  const now = useAsync(() => (us ? droughtAt(place.latitude, place.longitude).catch(() => null) : Promise.resolve(null)), [place.latitude, place.longitude, us]);
  const history = useAsync(() => (us ? getDroughtHistory(place).catch(() => null) : Promise.resolve(null)), [place.latitude, place.longitude, us]);
  if (!us) return <p className="aside">The drought archive covers the United States.</p>;
  const weeks = history.data?.weeks ?? [];
  const tick = { fill: colors.mist, fontSize: 12 };
  return (
    <>
      {now.data !== null && now.data !== undefined && (
        <p className="history-lead">
          This week: {now.data < 0 ? 'no drought' : DROUGHT_LEVELS[now.data].label.toLowerCase()} at {place.name}.
        </p>
      )}
      {history.loading && <p className="status">Loading weekly drought maps since 2000…</p>}
      {weeks.length > 0 && (
        <>
          <p className="aside">Share of {history.data.county} in drought each week since {weeks[0].date.slice(0, 4)}.</p>
          <div className="chart">
            <ResponsiveContainer width="100%" height={200}>
              <AreaChart data={weeks} margin={{ top: 8, right: 8, bottom: 0, left: -8 }}>
                <CartesianGrid stroke={colors.line} vertical={false} />
                <XAxis dataKey="date" tick={tick} stroke={colors.line} tickFormatter={(d) => d.slice(0, 4)} minTickGap={40} />
                <YAxis tick={tick} stroke={colors.line} domain={[0, 100]} unit="%" />
                <Tooltip contentStyle={tipStyle(colors)} formatter={(v, name) => [`${Math.round(v)}%`, name]} />
                {[1, 2, 3, 4].map((dm) => (
                  <Area key={dm} dataKey={`d${dm}`} name={`${DROUGHT_LEVELS[dm].label} or worse`} stroke="none" fill={DROUGHT_LEVELS[dm].color} fillOpacity={0.85} isAnimationActive={false} />
                ))}
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </>
      )}
    </>
  );
}

export default function WaterView({ place, units, colors, region, onOpenMap }) {
  const u = UNIT_SYSTEMS[units];
  const land = useAsync(() => getLandWater(place, units), [place.latitude, place.longitude, units]);
  const river = useAsync(() => getRiver(place).catch(() => null), [place.latitude, place.longitude]);
  const tick = { fill: colors.mist, fontSize: 12 };

  if (land.error) return <ErrorNote error={land.error} what="soil and water data" />;
  if (!land.data) return <Loading>Measuring the water in the ground…</Loading>;

  const now = new Date(Date.now() + land.data.utc_offset_seconds * 1000).toISOString().slice(0, 13);
  const today = now.slice(0, 10);
  const soil = soilStatus(land.data.hourly, `${now}:00`);
  const past = waterBalance(land.data.daily, today);
  const digits = precipDigits(units);
  const daily = land.data.daily;
  const ahead = daily.time.reduce(
    (acc, d, i) => (d >= today ? { rain: acc.rain + (daily.precipitation_sum[i] ?? 0), demand: acc.demand + (daily.et0_fao_evapotranspiration[i] ?? 0) } : acc),
    { rain: 0, demand: 0 }
  );
  const soilRows = land.data.hourly.time
    .map((t, i) => ({ t, top: land.data.hourly.soil_moisture_0_to_1cm[i], deep: land.data.hourly.soil_moisture_9_to_27cm[i] }))
    .filter((_, i) => i % 3 === 0);
  const flow = river.data ? riverStatus(river.data.daily, today) : null;
  const amount = (v) => `${round(v, digits)} ${u.precip}`;

  return (
    <div className="water">
      <TimeBlock time="present" title="Water in the land now">
        {soil && (
          <p className="history-lead">
            The topsoil is {soil.label} ({round(soil.now * 100)}% water by volume),{' '}
            {soil.position < 0.15 ? 'near the driest' : soil.position > 0.85 ? 'near the wettest' : 'in the middle of the range'} it’s been this month.
          </p>
        )}
        <div className="chart">
          <ResponsiveContainer width="100%" height={200}>
            <ComposedChart data={soilRows} margin={{ top: 8, right: 8, bottom: 0, left: -12 }}>
              <CartesianGrid stroke={colors.line} vertical={false} />
              <XAxis dataKey="t" tick={tick} stroke={colors.line} tickFormatter={(t) => shortDate(t.slice(0, 10))} minTickGap={40} />
              <YAxis tick={tick} stroke={colors.line} tickFormatter={(v) => `${Math.round(v * 100)}%`} />
              <Tooltip contentStyle={tipStyle(colors)} labelFormatter={(t) => longDate(t.slice(0, 10))} formatter={(v, name) => [`${round(v * 100)}%`, name]} />
              <ReferenceLine x={soilRows.find((r) => r.t >= `${now}:00`)?.t} stroke={colors.mist} strokeDasharray="3 3" label={{ value: 'now', fill: colors.mist, fontSize: 12 }} />
              <Line dataKey="top" name="Topsoil (0–1 cm)" stroke={colors.ember} dot={false} strokeWidth={2} isAnimationActive={false} />
              <Line dataKey="deep" name="Root zone (9–27 cm)" stroke={colors.rain} dot={false} strokeWidth={2} isAnimationActive={false} />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
        <p className="chart-key">
          <span className="key-swatch" style={{ background: colors.ember }} /> Topsoil
          <span className="key-swatch" style={{ background: colors.rain }} /> Root zone
        </p>
        <LocalWater place={place} units={units} region={region} onOpenMap={onOpenMap} />
      </TimeBlock>

      <TimeBlock time="future" title="The week ahead">
        <p className="history-lead">
          The next 7 days bring about {amount(ahead.rain)} of rain, while the air could draw {amount(ahead.demand)} back out of wet ground and plants:{' '}
          {ahead.rain - ahead.demand >= 0 ? 'the land should gain water.' : 'the land keeps drying.'}
        </p>
        {flow && (
          <>
            <p>
              <strong>The nearest large river</strong> is running about {round(flow.now, 1)} m³/s
              {flow.ratio !== null &&
                `, ${flow.ratio > 1.5 ? `${round(flow.ratio, 1)}× its 30-day average` : flow.ratio < 0.67 ? 'well below its 30-day average' : 'close to its 30-day average'}`}
              . The highest forecast run reaches {round(flow.peak.value, 1)} m³/s around {longDate(flow.peak.date)}.
            </p>
            <div className="chart">
              <ResponsiveContainer width="100%" height={180}>
                <ComposedChart
                  data={river.data.daily.time.map((d, i) => ({
                    d,
                    flow: river.data.daily.river_discharge[i],
                    range: [river.data.daily.river_discharge_min?.[i], river.data.daily.river_discharge_max?.[i]],
                  }))}
                  margin={{ top: 8, right: 8, bottom: 0, left: -8 }}
                >
                  <CartesianGrid stroke={colors.line} vertical={false} />
                  <XAxis dataKey="d" tick={tick} stroke={colors.line} tickFormatter={shortDate} minTickGap={40} />
                  <YAxis tick={tick} stroke={colors.line} />
                  <Tooltip contentStyle={tipStyle(colors)} formatter={(v, name) => [Array.isArray(v) ? `${round(v[0], 1)}–${round(v[1], 1)} m³/s` : `${round(v, 1)} m³/s`, name]} />
                  <ReferenceLine x={today} stroke={colors.mist} strokeDasharray="3 3" />
                  <Area dataKey="range" name="Forecast range" stroke="none" fill={colors.rain} fillOpacity={0.2} isAnimationActive={false} />
                  <Line dataKey="flow" name="Flow" stroke={colors.rain} dot={false} strokeWidth={2} isAnimationActive={false} />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
            <p className="aside">Global Flood Awareness System, 5 km grid; it follows the largest modeled river nearby. Not a flood warning service.</p>
          </>
        )}
      </TimeBlock>

      <TimeBlock time="past" title="The last month, and drought since 2000">
        <p className="history-lead">
          Over the past 30 days, {amount(past.rain)} of rain fell while the air could have evaporated {amount(past.demand)}
          {past.balance < 0 ? `: a shortfall of ${amount(-past.balance)}.` : `: a surplus of ${amount(past.balance)}.`}
        </p>
        <DroughtPast place={place} region={region} colors={colors} />
        <p className="aside">Rain season totals against normal are on the Past page.</p>
      </TimeBlock>
    </div>
  );
}
