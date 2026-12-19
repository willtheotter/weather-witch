// Data Deck cards for air and water: AQI with its category bands, pollen
// where a source covers it, waves with the tide on coasts, and a river's
// level against its flood stages.
import { useMemo } from 'react';
import { getAirDetail, getRiver } from '../../api/environment.js';
import { getOceanSeries } from '../../api/series.js';
import { getTideCurve, nearestTideStation } from '../../api/tides.js';
import { FLOOD_BY_STATUS, getFloodDetail, getFloodGauges } from '../../api/water.js';
import { AQI_LEVELS, aqiLevel } from '../../api/air.js';
import { getPollen, grainsLabel, pollenName } from '../../data/providers/pollen';
import { hasBackend } from '../../api/backend.js';
import { haversineKm } from '../../lib/geo.js';
import { useAsync } from '../../hooks/useAsync.js';
import { round } from '../../utils/format.js';
import Chart from '../../components/charts/Chart.jsx';
import { CHART_HEIGHT, Empty, Frame, TimeChart, dayHour, longDay, nowRow, peak } from './Card.jsx';
import { Bars } from './viewCards.jsx';

const HOURS_48 = 48 * 3600 * 1000;
const next48 = (rows) => {
  const from = Date.now() - 3600 * 1000;
  return rows.filter((r) => r.t >= from && r.t <= from + HOURS_48 + 3600 * 1000);
};
const placeOf = (focus) => ({ latitude: focus.lat, longitude: focus.lon });

// ---------- AQI, with the EPA's category bands behind the line ----------

export function AqiCard({ focus, label, colors, mapTime, onHoverTime }) {
  const air = useAsync(() => getAirDetail(placeOf(focus)), [focus.lat, focus.lon]);
  const rows = useMemo(() => {
    const h = air.data?.hourly ?? {};
    return next48((h.time ?? []).map((time, i) => ({ t: Date.parse(time), aqi: h.us_aqi?.[i], pm: h.pm2_5?.[i] })));
  }, [air.data]);
  const now = nowRow(rows);
  const worst = peak(rows, 'aqi');
  const top = Math.max(150, Math.ceil(((worst?.aqi ?? 0) + 20) / 50) * 50);
  const note = !worst ? null : worst.aqi <= 50 ? 'Clean air all the way through: open the windows.' : worst.aqi <= 100 ? `Fine for most; the haziest stretch is around ${dayHour(worst.t)}.` : `Sensitive lungs should take it easy around ${dayHour(worst.t)}, when AQI reaches ${round(worst.aqi)}.`;
  return (
    <Frame
      title="Air quality"
      cards={now && Number.isFinite(now.aqi) ? [{ label: `now, ${aqiLevel(now.aqi).label.toLowerCase()}`, value: `AQI ${round(now.aqi)}` }, { label: 'Worst', value: `${round(worst.aqi)}`, sub: dayHour(worst.t) }, { label: 'Fine particles now', value: `${round(now.pm)} µg/m³` }] : []}
      summary={note}
      state={air}
      note="Modeled US AQI, including smoke. Ground monitors (the Air monitors layer) measure it directly."
    >
      {rows.length > 1 && (
        <TimeChart
          title={`Modeled air quality index at ${label}, hour by hour`}
          rows={rows}
          colors={colors}
          mapTime={mapTime}
          onHoverTime={onHoverTime}
          y={{ min: 0, max: top }}
          series={[
            { key: 'aqi', label: 'AQI', type: 'line', color: colors.moonlight, width: 2, format: (v) => `${round(v)} (${aqiLevel(v).label.toLowerCase()})` },
            { key: 'pm', label: 'PM2.5', type: 'line', color: colors.mist, width: 1, dash: [4, 4], format: (v) => `${round(v)} µg/m³` },
          ]}
          refs={{ hBands: AQI_LEVELS.map((b, i) => ({ from: i ? AQI_LEVELS[i - 1].max : 0, to: Math.min(top, b.max), color: b.color, opacity: 0.16 })).filter((b) => b.from < top) }}
        />
      )}
    </Frame>
  );
}

// ---------- pollen (Open-Meteo covers Europe, in season) ----------

const POLLEN_COLOR = { Low: '#5fb36b', Moderate: '#e5c84a', High: '#f0883a', 'Very high': '#e0453a' };
const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export function PollenCard({ focus }) {
  const pollen = useAsync(() => getPollen(placeOf(focus), today()), [focus.lat, focus.lon]);
  const p = pollen.data;
  if (p?.status === 'available') {
    const top = p.types[0];
    return (
      <Bars
        title="Pollen"
        lead={{ value: top.level, label: `${pollenName(top.name)}, the worst today` }}
        summary={top.level === 'Low' ? 'Light pollen today.' : `${pollenName(top.name)} pollen is ${top.level.toLowerCase()}: allergy sufferers, keep windows shut.`}
        rows={p.types.map((t) => ({ key: t.id, name: pollenName(t.name), value: Math.round(t.peak * 10) / 10, color: POLLEN_COLOR[t.level], detail: `${t.level}, ${grainsLabel(t.peak)}` }))}
        unit=""
      />
    );
  }
  return (
    <Frame title="Pollen" state={pollen}>
      {p && <Empty>{p.status === 'none' ? 'No pollen in the air today.' : 'No free pollen source covers this place yet (Open-Meteo’s covers Europe, in season).'}</Empty>}
    </Frame>
  );
}

// ---------- waves and tide ----------

export function MarineCard({ focus, label, imperial, units, colors, mapTime, onHoverTime }) {
  const ocean = useAsync(() => getOceanSeries(focus.lat, focus.lon), [focus.lat, focus.lon]);
  const tide = useAsync(async () => {
    const station = await nearestTideStation(placeOf(focus), 60);
    return station ? { station, curve: await getTideCurve(station.id, units).catch(() => null) } : null;
  }, [focus.lat, focus.lon, units]);
  const unit = imperial ? 'ft' : 'm';
  const rows = useMemo(() => {
    const h = ocean.data?.hourly ?? {};
    const byHour = new Map((tide.data?.curve ?? []).map((p) => [Math.round(p.t / 3600e3), p.height]));
    const waves = (h.time ?? []).map((time, i) => {
      const t = Date.parse(time);
      const w = h.wave_height?.[i];
      const sst = h.sea_surface_temperature?.[i];
      return { t, waves: Number.isFinite(w) ? (imperial ? w * 3.28084 : w) : null, sst: Number.isFinite(sst) ? (imperial ? (sst * 9) / 5 + 32 : sst) : null, tide: byHour.get(Math.round(t / 3600e3)) ?? null };
    });
    return next48(waves);
  }, [ocean.data, tide.data, imperial]);
  const hasWaves = rows.some((r) => r.waves !== null);
  const hasTide = rows.some((r) => r.tide !== null);
  const now = nowRow(rows);
  const big = peak(rows, 'waves');
  const highTide = peak(
    rows.filter((r) => r.t > Date.now()),
    'tide'
  );
  const station = tide.data?.station;
  const loading = ocean.loading || tide.loading;
  const note = !hasWaves && !hasTide ? null : [big && `Waves up to ${big.waves.toFixed(1)} ${unit} around ${dayHour(big.t)}.`, highTide && `Next high tide near ${dayHour(highTide.t)}.`].filter(Boolean).join(' ');
  return (
    <Frame
      title="Waves and tide"
      cards={now && hasWaves ? [{ label: 'waves now', value: `${now.waves.toFixed(1)} ${unit}` }, ...(now.sst !== null ? [{ label: 'Sea', value: `${round(now.sst)}°` }] : []), ...(hasTide && now.tide !== null ? [{ label: 'Tide now', value: `${now.tide.toFixed(1)} ${unit}` }] : [])] : []}
      summary={note || null}
      state={{ loading, error: ocean.error }}
      note={station ? `Tide at ${station.name}, ${Math.round(station.km)} km away (NOAA), above mean lower low water.` : hasWaves ? 'No NOAA tide station within 60 km.' : null}
    >
      {!loading &&
        (hasWaves || hasTide ? (
          <TimeChart
            title={`Wave height and tide at ${label}, hour by hour`}
            rows={rows}
            colors={colors}
            mapTime={mapTime}
            onHoverTime={onHoverTime}
            y={{ min: 0, unit: ` ${unit}` }}
            series={[
              ...(hasWaves ? [{ key: 'waves', label: 'Waves', type: 'area', color: '#2b6fb8', opacity: 0.3, width: 2, connect: true, base: 0, format: (v) => `${v.toFixed(1)} ${unit}` }] : []),
              ...(hasTide ? [{ key: 'tide', label: 'Tide', type: 'line', color: '#2fc6c0', width: 1.5, dash: [5, 4], connect: true, format: (v) => `${v.toFixed(1)} ${unit}` }] : []),
            ]}
          />
        ) : (
          <Empty>This spot isn’t on the coast. Tap the ocean, or a coast, to chart waves and tide.</Empty>
        ))}
    </Frame>
  );
}

// ---------- river: a gauge against flood stage, or modeled flow ----------

const STAGE_COLOR = { action: '#e8cf45', minor: '#f08a2b', moderate: '#e0302b', major: '#b23ad9' };
const STAGE_LABEL = { action: 'Action', minor: 'Minor flood', moderate: 'Moderate flood', major: 'Major flood' };

/** The nearest NWS forecast gauge within about 80 km, with its readings. */
async function nearestGauge(focus) {
  const d = 0.75;
  const gauges = await getFloodGauges({ south: focus.lat - d, north: focus.lat + d, west: focus.lon - d, east: focus.lon + d });
  const near = gauges.map((g) => ({ ...g, km: haversineKm(focus.lat, focus.lon, g.latitude, g.longitude) })).sort((a, b) => a.km - b.km)[0];
  if (!near || near.km > 80) return null;
  return { gauge: near, detail: hasBackend ? await getFloodDetail(near.id).catch(() => null) : null };
}

function GaugeChart({ gauge, detail, imperial, colors, mapTime, onHoverTime }) {
  const toUser = (ft) => (imperial ? ft : ft * 0.3048);
  const unit = imperial ? 'ft' : 'm';
  const observed = (detail.observed ?? []).map((p) => ({ t: Date.parse(p.time), observed: toUser(p.value) }));
  const forecast = (detail.forecast ?? []).map((p) => ({ t: Date.parse(p.time), forecast: toUser(p.value) }));
  if (observed.length && forecast.length) forecast.unshift({ t: observed.at(-1).t, forecast: observed.at(-1).observed });
  const rows = [...observed, ...forecast].sort((a, b) => a.t - b.t);
  const stages = (detail.thresholds ?? []).map((t) => ({ ...t, value: toUser(t.stage) }));
  const flood = stages.find((s) => s.category === 'minor');
  const crest = forecast.slice(1).reduce((a, p) => (!a || p.forecast > a.forecast ? p : a), null);
  const nowLevel = observed.at(-1)?.observed;
  const values = [...rows.map((p) => p.observed ?? p.forecast), ...stages.map((s) => s.value)].filter(Number.isFinite);
  const status = FLOOD_BY_STATUS[gauge.status];
  const below = flood && Number.isFinite(nowLevel) ? flood.value - nowLevel : null;
  return (
    <Frame
      title="River level"
      source="NOAA National Water Prediction Service"
      cards={Number.isFinite(nowLevel) ? [{ label: 'now', value: `${nowLevel.toFixed(1)} ${unit}` }, ...(flood ? [{ label: 'Flood stage', value: `${flood.value.toFixed(1)} ${unit}` }] : []), ...(crest ? [{ label: 'Forecast crest', value: `${crest.forecast.toFixed(1)} ${unit}`, sub: dayHour(crest.t) }] : [])] : []}
      summary={status ? `${status.label} on ${gauge.river ?? 'the river'}${below !== null && below > 0 ? `; ${below.toFixed(1)} ${unit} below flood stage now` : ''}.` : null}
      note={`${gauge.name}, ${Math.round(gauge.km)} km away. Solid: measured. Dashed: NWS forecast. Lines: flood stages.`}
    >
      {rows.length > 1 ? (
        <TimeChart
          title={`${gauge.name}: water level measured and forecast, with flood stages`}
          rows={rows}
          colors={colors}
          mapTime={mapTime}
          onHoverTime={onHoverTime}
          y={{ min: Math.floor(Math.min(...values) - 1), max: Math.ceil(Math.max(...values) + 1), unit: ` ${unit}` }}
          series={[
            { key: 'observed', label: 'Measured', type: 'line', color: colors.moonlight, width: 2, connect: true, format: (v) => `${v.toFixed(1)} ${unit}` },
            { key: 'forecast', label: 'Forecast', type: 'line', color: status?.color ?? colors.ember, width: 2, dash: [6, 4], connect: true, format: (v) => `${v.toFixed(1)} ${unit}` },
          ]}
          refs={{ hLines: stages.map((s) => ({ y: s.value, color: STAGE_COLOR[s.category], dash: [4, 3], label: STAGE_LABEL[s.category] })) }}
        />
      ) : (
        <Empty>No readings from this gauge right now.</Empty>
      )}
    </Frame>
  );
}

function ModeledRiver({ focus, label, colors }) {
  const river = useAsync(() => getRiver(placeOf(focus)), [focus.lat, focus.lon]);
  const d = river.data?.daily ?? {};
  const rows = (d.time ?? []).map((time, i) => ({ t: Date.parse(`${time}T12:00:00`), flow: d.river_discharge?.[i], median: d.river_discharge_median?.[i], lo: d.river_discharge_min?.[i], hi: d.river_discharge_max?.[i] }));
  const now = nowRow(rows);
  const ratio = now?.flow && now?.median ? now.flow / now.median : null;
  const has = rows.some((r) => Number.isFinite(r.flow) && r.flow > 0);
  return (
    <Frame
      title="River flow"
      cards={has && now ? [{ label: 'now', value: `${round(now.flow)} m³/s` }, ...(ratio ? [{ label: 'Of normal', value: `${Math.round(ratio * 100)}%` }] : [])] : []}
      summary={ratio === null ? null : ratio > 2 ? 'Running high: well above normal for the date.' : ratio < 0.5 ? 'Running low for the date.' : 'Flowing about normally for the date.'}
      state={river}
      source="GloFAS river model via Open-Meteo"
      note="Modeled flow of the nearest large river (a 5 km grid), not a gauge. No NWS forecast gauge within 80 km."
    >
      {has ? (
        <Chart
          title={`Modeled river flow near ${label}, 30 days back and 30 ahead, with the usual range`}
          rows={rows}
          height={CHART_HEIGHT}
          colors={colors}
          x={{ type: 'time', key: 't', label: 'Day', tick: longDay, format: (r) => longDay(r.t), minGap: 50 }}
          y={{ min: 0, tick: (v) => round(v) }}
          series={[
            { key: 'hi', lowKey: 'lo', label: 'Usual range', type: 'band', color: '#4f93c9', opacity: 0.15 },
            { key: 'median', label: 'Usual', type: 'line', color: colors.mist, width: 1, dash: [4, 4], format: (v) => `${round(v)} m³/s` },
            { key: 'flow', label: 'Flow', type: 'line', color: '#4f93c9', width: 2, format: (v) => `${round(v)} m³/s` },
          ]}
          refs={{ vLines: [{ x: Date.now(), color: colors.mist, dash: [2, 3], label: 'Now' }] }}
        />
      ) : (
        !river.loading && <Empty>No modeled river near this spot.</Empty>
      )}
    </Frame>
  );
}

export function RiverCard(props) {
  const { focus } = props;
  const near = useAsync(() => nearestGauge(focus).catch(() => null), [focus.lat, focus.lon]);
  if (near.loading) return <Frame title="River level" state={{ loading: true }} />;
  if (near.data?.detail) return <GaugeChart gauge={near.data.gauge} detail={near.data.detail} {...props} />;
  return <ModeledRiver {...props} />;
}
