// The chart under the map. Every layer gets one: a 48-hour forecast at the
// focus point for the weather layers, a ranked list of what's in view for the
// marker layers, a drought timeline, or a terrain profile for "Map only".
import {
  Area,
  Bar,
  BarChart,
  Cell,
  ComposedChart,
  Line,
  ReferenceArea,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from 'recharts';
import { getElevationProfile, getOceanSeries, getPointSeries } from '../api/series.js';
import { getSmokeForecast } from '../api/wildfire.js';
import { getDroughtHistory } from '../api/history.js';
import { DROUGHT_LEVELS } from '../api/drought.js';
import { SAMPLED, fosberg } from '../api/sampled.js';
import { TO_MPH } from '../api/fireOutlook.js';
import { storageLevel, snowLevel } from '../api/water.js';
import { aqiLevel } from '../api/air.js';
import { alertColor } from '../api/alerts.js';
import { quakeAge, quakeRadius } from '../api/quakes.js';
import { hasBackend } from '../api/backend.js';
import { useAsync } from '../hooks/useAsync.js';
import { friendlyError } from '../api/errors.js';
import { UNIT_SYSTEMS } from '../config.js';
import { round } from '../utils/format.js';

const dayHour = (ms) => new Date(ms).toLocaleString([], { weekday: 'short', hour: 'numeric' });
const tickHour = (ms) => {
  const d = new Date(ms);
  const h = d.getHours();
  return h === 0 ? d.toLocaleDateString([], { weekday: 'short' }) : `${h % 12 || 12}${h < 12 ? 'a' : 'p'}`;
};
const longDay = (ms) => new Date(ms).toLocaleDateString([], { month: 'short', day: 'numeric' });
const year = (ms) => String(new Date(ms).getFullYear());

const inView = (item, b) =>
  !b || (item.latitude >= b.south && item.latitude <= b.north && item.longitude >= b.west && item.longitude <= b.east);

function theme(colors) {
  return {
    tick: { fill: colors.mist, fontSize: 11 },
    tooltip: { background: colors.surface, border: `1px solid ${colors.line}`, color: colors.moonlight },
  };
}

function Frame({ title, summary, note, state, children }) {
  return (
    <section className="layer-chart" aria-label={title}>
      <h3>{title}</h3>
      {summary && <p className="layer-chart-summary">{summary}</p>}
      {state?.loading && <p className="aside">Loading the chart…</p>}
      {state?.error && <p className="aside">This chart isn’t available right now: {friendlyError(state.error)}.</p>}
      {children}
      {note && <p className="aside">{note}</p>}
    </section>
  );
}

const peak = (rows, key, pick = Math.max) => {
  const values = rows.map((r) => r[key]).filter(Number.isFinite);
  if (!values.length) return null;
  const v = pick(...values);
  return rows.find((r) => r[key] === v);
};

// ---------- 48-hour forecast at the focus point ----------

const POINT_TITLES = {
  rain: 'Rain',
  wind: 'Wind',
  temperature: 'Temperature',
  clouds: 'Cloud cover',
  fireDanger: 'Fire danger',
  snow: 'Snowfall',
};

function PointChart({ kind, focus, label, units, imperial, colors }) {
  const series = useAsync(() => getPointSeries(focus.lat, focus.lon, units), [focus.lat, focus.lon, units]);
  const unit = UNIT_SYSTEMS[units];
  const mph = TO_MPH[unit?.wind] ?? 1;
  const h = series.data?.hourly ?? {};
  const rows = (h.time ?? []).map((time, i) => {
    const temp = h.temperature_2m?.[i];
    const wind = h.wind_speed_10m?.[i];
    return {
      t: Date.parse(time),
      temp,
      feels: h.apparent_temperature?.[i],
      precip: h.precipitation?.[i],
      chance: h.precipitation_probability?.[i],
      wind,
      gust: h.wind_gusts_10m?.[i],
      cloud: h.cloud_cover?.[i],
      low: h.cloud_cover_low?.[i],
      high: h.cloud_cover_high?.[i],
      snow: h.snowfall?.[i],
      danger: fosberg(imperial ? temp : (temp * 9) / 5 + 32, h.relative_humidity_2m?.[i], wind * mph),
    };
  });
  const { tick, tooltip } = theme(colors);
  const now = Date.now();
  const snowUnit = imperial ? 'in' : 'cm';
  const sum = (key) => rows.reduce((a, r) => a + (Number.isFinite(r[key]) ? r[key] : 0), 0);

  let summary = null;
  if (rows.length) {
    if (kind === 'rain') {
      const total = sum('precip');
      const likely = peak(rows, 'chance');
      summary = `${total >= 0.01 ? `About ${total.toFixed(imperial ? 2 : 1)} ${unit.precip} of rain` : 'Little or no rain'} in the next 48 hours${
        likely?.chance ? `; the best chance is ${likely.chance}% around ${dayHour(likely.t)}` : ''
      }.`;
    } else if (kind === 'wind') {
      const g = peak(rows, 'gust');
      summary = g ? `Strongest gust about ${round(g.gust)} ${unit.wind} around ${dayHour(g.t)}.` : null;
    } else if (kind === 'temperature') {
      const hi = peak(rows, 'temp');
      const lo = peak(rows, 'temp', Math.min);
      summary = hi && lo ? `High of ${round(hi.temp)}° around ${dayHour(hi.t)}, low of ${round(lo.temp)}° around ${dayHour(lo.t)}.` : null;
    } else if (kind === 'clouds') {
      const clear = peak(rows, 'cloud', Math.min);
      const grey = peak(rows, 'cloud');
      summary = clear && grey ? `Clearest around ${dayHour(clear.t)} (${clear.cloud}% cloud); cloudiest around ${dayHour(grey.t)} (${grey.cloud}%).` : null;
    } else if (kind === 'fireDanger') {
      const d = peak(rows, 'danger');
      const label = d && [...SAMPLED.fireDanger.stops].reverse().find((s) => d.danger >= s.min)?.label.toLowerCase();
      summary = d ? `Peaks at index ${Math.round(d.danger)} (${label}) around ${dayHour(d.t)}.` : null;
    } else if (kind === 'snow') {
      const total = sum('snow');
      summary = total > 0 ? `About ${total.toFixed(1)} ${snowUnit} of new snow in the next 48 hours.` : 'No snow expected in the next 48 hours.';
    }
  }

  const xAxis = (
    <XAxis dataKey="t" type="number" scale="time" domain={['dataMin', 'dataMax']} tick={tick} stroke={colors.line} tickFormatter={tickHour} minTickGap={22} />
  );
  const nowLine = <ReferenceLine x={now} stroke={colors.mist} strokeDasharray="2 3" />;
  const fmtTip = (suffix) => (v, name) => [`${round(v, suffix === '%' ? 0 : 1)}${suffix}`, name];

  let chart = null;
  if (rows.length) {
    if (kind === 'rain') {
      chart = (
        <ComposedChart data={rows} margin={{ top: 8, right: 0, bottom: 0, left: -12 }}>
          {xAxis}
          <YAxis yAxisId="p" tick={tick} stroke={colors.line} domain={[0, 'auto']} />
          <YAxis yAxisId="c" orientation="right" tick={tick} stroke={colors.line} domain={[0, 100]} unit="%" />
          <Tooltip contentStyle={tooltip} labelFormatter={dayHour} formatter={(v, name) => [name === 'Chance' ? `${v}%` : `${v} ${unit.precip}`, name]} />
          <Bar yAxisId="p" dataKey="precip" name="Rain" fill="#4fa7c9" isAnimationActive={false} />
          <Line yAxisId="c" dataKey="chance" name="Chance" stroke={colors.mist} dot={false} strokeDasharray="5 4" isAnimationActive={false} />
          {/* Two y-axes here, so the "now" line has to say which one it belongs to. */}
          <ReferenceLine yAxisId="p" x={now} stroke={colors.mist} strokeDasharray="2 3" />
        </ComposedChart>
      );
    } else if (kind === 'wind') {
      chart = (
        <ComposedChart data={rows} margin={{ top: 8, right: 8, bottom: 0, left: -12 }}>
          {xAxis}
          <YAxis tick={tick} stroke={colors.line} domain={[0, 'auto']} />
          <Tooltip contentStyle={tooltip} labelFormatter={dayHour} formatter={(v, name) => [`${round(v)} ${unit.wind}`, name]} />
          <Area dataKey="wind" name="Wind" stroke="#4fa7c9" fill="#4fa7c9" fillOpacity={0.2} isAnimationActive={false} />
          <Line dataKey="gust" name="Gusts" stroke="#f0883a" strokeDasharray="5 4" dot={false} isAnimationActive={false} />
          {nowLine}
        </ComposedChart>
      );
    } else if (kind === 'temperature') {
      chart = (
        <ComposedChart data={rows} margin={{ top: 8, right: 8, bottom: 0, left: -12 }}>
          {xAxis}
          <YAxis tick={tick} stroke={colors.line} domain={['auto', 'auto']} unit="°" />
          <Tooltip contentStyle={tooltip} labelFormatter={dayHour} formatter={fmtTip('°')} />
          <Area dataKey="temp" name="Temperature" stroke={colors.ember} fill={colors.ember} fillOpacity={0.18} isAnimationActive={false} />
          <Line dataKey="feels" name="Feels like" stroke={colors.mist} strokeDasharray="5 4" dot={false} isAnimationActive={false} />
          {nowLine}
        </ComposedChart>
      );
    } else if (kind === 'clouds') {
      chart = (
        <ComposedChart data={rows} margin={{ top: 8, right: 8, bottom: 0, left: -12 }}>
          {xAxis}
          <YAxis tick={tick} stroke={colors.line} domain={[0, 100]} unit="%" />
          <Tooltip contentStyle={tooltip} labelFormatter={dayHour} formatter={fmtTip('%')} />
          <Area dataKey="cloud" name="All clouds" stroke="#9aa3ad" fill="#9aa3ad" fillOpacity={0.3} isAnimationActive={false} />
          <Line dataKey="low" name="Low clouds and fog" stroke="#4fa7c9" dot={false} isAnimationActive={false} />
          <Line dataKey="high" name="High clouds" stroke={colors.mist} strokeDasharray="5 4" dot={false} isAnimationActive={false} />
          {nowLine}
        </ComposedChart>
      );
    } else if (kind === 'fireDanger') {
      const stops = SAMPLED.fireDanger.stops;
      chart = (
        <ComposedChart data={rows} margin={{ top: 8, right: 8, bottom: 0, left: -12 }}>
          {stops.map((s, i) => (
            <ReferenceArea
              key={s.label}
              y1={Number.isFinite(s.min) ? s.min : 0}
              y2={stops[i + 1]?.min ?? 120}
              fill={s.color}
              fillOpacity={0.12}
              stroke="none"
              ifOverflow="hidden"
            />
          ))}
          {xAxis}
          <YAxis tick={tick} stroke={colors.line} domain={[0, (max) => Math.max(60, Math.ceil(max / 10) * 10)]} />
          <Tooltip contentStyle={tooltip} labelFormatter={dayHour} formatter={(v) => [`index ${Math.round(v)}`, 'Fire danger']} />
          <Line dataKey="danger" name="Fire danger" stroke="#d6402b" strokeWidth={2} dot={false} isAnimationActive={false} />
          {nowLine}
        </ComposedChart>
      );
    } else if (kind === 'snow') {
      chart = (
        <ComposedChart data={rows} margin={{ top: 8, right: 8, bottom: 0, left: -12 }}>
          {xAxis}
          <YAxis tick={tick} stroke={colors.line} domain={[0, (max) => Math.max(0.5, max)]} />
          <Tooltip contentStyle={tooltip} labelFormatter={dayHour} formatter={(v) => [`${v} ${snowUnit}`, 'Snowfall']} />
          <Bar dataKey="snow" name="Snowfall" fill="#7fc8d8" isAnimationActive={false} />
          {nowLine}
        </ComposedChart>
      );
    }
  }

  return (
    <Frame
      title={`${POINT_TITLES[kind]} at ${label}, next 48 hours`}
      summary={summary}
      state={series}
      note="Click anywhere on the map to chart a different spot."
    >
      {chart && (
        <ResponsiveContainer width="100%" height={200}>
          {chart}
        </ResponsiveContainer>
      )}
    </Frame>
  );
}

// ---------- smoke: 4-day PM2.5 forecast ----------

function SmokeChart({ focus, label, colors }) {
  const smoke = useAsync(() => getSmokeForecast({ latitude: focus.lat, longitude: focus.lon }), [focus.lat, focus.lon]);
  const h = smoke.data?.hourly ?? {};
  const rows = (h.time ?? []).map((time, i) => ({ t: Date.parse(time), pm: h.pm2_5?.[i], aqi: h.us_aqi?.[i] }));
  const worst = peak(rows, 'pm');
  const { tick, tooltip } = theme(colors);
  return (
    <Frame
      title={`Smoke at ${label}, next 4 days`}
      summary={worst ? `Worst around ${dayHour(worst.t)}: ${round(worst.pm)} µg/m³ of fine particles${Number.isFinite(worst.aqi) ? ` (AQI ${round(worst.aqi)})` : ''}.` : null}
      state={smoke}
      note="Modeled fine particles (PM2.5). The dashed line at 35 µg/m³ is where air becomes unhealthy for sensitive groups."
    >
      {rows.length > 1 && (
        <ResponsiveContainer width="100%" height={200}>
          <ComposedChart data={rows} margin={{ top: 8, right: 8, bottom: 0, left: -12 }}>
            <XAxis dataKey="t" type="number" scale="time" domain={['dataMin', 'dataMax']} tick={tick} stroke={colors.line} tickFormatter={tickHour} minTickGap={28} />
            <YAxis tick={tick} stroke={colors.line} domain={[0, (max) => Math.max(40, Math.ceil(max / 10) * 10)]} />
            <Tooltip contentStyle={tooltip} labelFormatter={dayHour} formatter={(v, name) => [name === 'AQI' ? round(v) : `${round(v)} µg/m³`, name]} />
            <ReferenceLine y={35} stroke="#ff7e00" strokeDasharray="5 4" />
            <Area dataKey="pm" name="PM2.5" stroke="#8f6b5a" fill="#8f6b5a" fillOpacity={0.25} isAnimationActive={false} />
            <ReferenceLine x={Date.now()} stroke={colors.mist} strokeDasharray="2 3" />
          </ComposedChart>
        </ResponsiveContainer>
      )}
    </Frame>
  );
}

// ---------- ocean: 5 days at the focus point ----------

function OceanChart({ focus, label, imperial, oceanVar, colors }) {
  const ocean = useAsync(() => getOceanSeries(focus.lat, focus.lon), [focus.lat, focus.lon]);
  const h = ocean.data?.hourly ?? {};
  const sst = oceanVar === 'sst';
  const convert = (v) => (!Number.isFinite(v) ? null : sst ? (imperial ? (v * 9) / 5 + 32 : v) : imperial ? v * 3.28084 : v);
  const unitLabel = sst ? (imperial ? '°F' : '°C') : imperial ? 'ft' : 'm';
  const rows = (h.time ?? []).map((time, i) => ({
    t: Date.parse(time),
    v: convert(sst ? h.sea_surface_temperature?.[i] : h.wave_height?.[i]),
  }));
  const hasData = rows.some((r) => r.v !== null);
  const top = peak(rows, 'v');
  const low = peak(rows, 'v', Math.min);
  const { tick, tooltip } = theme(colors);
  return (
    <Frame
      title={`${sst ? 'Sea surface temperature' : 'Wave height'} at ${label}, next 5 days`}
      summary={
        hasData && top && low
          ? sst
            ? `Between ${round(low.v)} and ${round(top.v)}${unitLabel}.`
            : `Biggest waves about ${top.v.toFixed(1)} ${unitLabel} around ${dayHour(top.t)}.`
          : null
      }
      state={ocean}
      note={
        ocean.error || ocean.loading
          ? null
          : hasData
            ? 'Marine forecast from Open-Meteo. Click another spot on the water to compare.'
            : 'There’s no ocean data here. Click a spot on the ocean to chart it.'
      }
    >
      {hasData && (
        <ResponsiveContainer width="100%" height={200}>
          <ComposedChart data={rows} margin={{ top: 8, right: 8, bottom: 0, left: -12 }}>
            <XAxis dataKey="t" type="number" scale="time" domain={['dataMin', 'dataMax']} tick={tick} stroke={colors.line} tickFormatter={tickHour} minTickGap={28} />
            <YAxis tick={tick} stroke={colors.line} domain={sst ? ['auto', 'auto'] : [0, 'auto']} unit={` ${unitLabel}`} />
            <Tooltip contentStyle={tooltip} labelFormatter={dayHour} formatter={(v) => [`${v.toFixed(1)} ${unitLabel}`, sst ? 'Sea surface' : 'Waves']} />
            <Area dataKey="v" stroke="#2b6fb8" fill="#4fa7c9" fillOpacity={0.25} connectNulls isAnimationActive={false} />
            <ReferenceLine x={Date.now()} stroke={colors.mist} strokeDasharray="2 3" />
          </ComposedChart>
        </ResponsiveContainer>
      )}
    </Frame>
  );
}

// ---------- drought: county history since 2000 ----------

function DroughtChart({ focus, label, colors }) {
  const history = useAsync(
    () => (hasBackend ? getDroughtHistory({ latitude: focus.lat, longitude: focus.lon, name: label }) : Promise.resolve(null)),
    [focus.lat, focus.lon]
  );
  if (!hasBackend) return null;
  const weeks = history.data?.weeks ?? [];
  const rows = weeks.map((w) => ({ ...w, t: Date.parse(`${w.date}T12:00:00`) }));
  const worst = rows.reduce((a, w) => (!a || (w.d3 ?? 0) > (a.d3 ?? 0) ? w : a), null);
  const latest = rows.at(-1);
  const { tick, tooltip } = theme(colors);
  return (
    <Frame
      title={history.data?.county ? `Drought in ${history.data.county} since ${year(rows[0]?.t ?? Date.now())}` : `Drought history near ${label}`}
      summary={
        latest
          ? `Now ${Math.round(latest.d1 ?? 0)}% of the county is in drought.${worst?.d3 > 0 ? ` Extreme drought peaked at ${Math.round(worst.d3)}% in ${longDay(worst.t)}, ${year(worst.t)}.` : ''}`
          : null
      }
      state={history}
      note="Weekly share of the county in each drought level, from the US Drought Monitor. US counties only."
    >
      {rows.length > 1 && (
        <ResponsiveContainer width="100%" height={200}>
          <ComposedChart data={rows} margin={{ top: 8, right: 8, bottom: 0, left: -12 }}>
            <XAxis dataKey="t" type="number" scale="time" domain={['dataMin', 'dataMax']} tick={tick} stroke={colors.line} tickFormatter={year} minTickGap={40} />
            <YAxis tick={tick} stroke={colors.line} domain={[0, 100]} unit="%" />
            <Tooltip contentStyle={tooltip} labelFormatter={longDay} formatter={(v, name) => [`${Math.round(v)}%`, name]} />
            {[1, 2, 3, 4].map((dm) => (
              <Area
                key={dm}
                dataKey={`d${dm}`}
                name={`${DROUGHT_LEVELS[dm].label} or worse`}
                stroke="none"
                fill={DROUGHT_LEVELS[dm].color}
                fillOpacity={0.85}
                isAnimationActive={false}
              />
            ))}
          </ComposedChart>
        </ResponsiveContainer>
      )}
    </Frame>
  );
}

// ---------- map only: terrain profile across the view ----------

function ProfileChart({ focus, label, bounds, imperial, colors }) {
  const profile = useAsync(
    () => (bounds ? getElevationProfile(focus.lat, bounds.west, bounds.east) : Promise.resolve(null)),
    [focus.lat, bounds?.west, bounds?.east]
  );
  const rows = (profile.data ?? []).map((p) => ({
    x: imperial ? p.km * 0.621371 : p.km,
    h: p.meters === null ? null : imperial ? p.meters * 3.28084 : p.meters,
  }));
  const hi = peak(rows, 'h');
  const { tick, tooltip } = theme(colors);
  const hUnit = imperial ? 'ft' : 'm';
  const dUnit = imperial ? 'mi' : 'km';
  return (
    <Frame
      title={`Terrain across the map at ${label}`}
      summary={hi ? `Highest ground on this line: ${Math.round(hi.h).toLocaleString()} ${hUnit}, ${Math.round(hi.x)} ${dUnit} from the left edge.` : null}
      state={profile}
      note="A west-to-east slice through the marked point (or your place), as wide as the map. Pan or zoom to change it."
    >
      {rows.length > 1 && (
        <ResponsiveContainer width="100%" height={200}>
          <ComposedChart data={rows} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
            <XAxis dataKey="x" type="number" domain={['dataMin', 'dataMax']} tick={tick} stroke={colors.line} unit={` ${dUnit}`} tickFormatter={(v) => Math.round(v)} />
            <YAxis tick={tick} stroke={colors.line} domain={[0, 'auto']} tickFormatter={(v) => Math.round(v).toLocaleString()} />
            <Tooltip contentStyle={tooltip} labelFormatter={(v) => `${Math.round(v)} ${dUnit} from the left edge`} formatter={(v) => [`${Math.round(v).toLocaleString()} ${hUnit}`, 'Elevation']} />
            <Area dataKey="h" stroke="#7a6a52" fill="#b9a27d" fillOpacity={0.5} connectNulls isAnimationActive={false} />
          </ComposedChart>
        </ResponsiveContainer>
      )}
    </Frame>
  );
}

// ---------- marker layers: ranked bars of what's in view ----------

function Bars({ title, summary, note, rows, unit, colors, onSelect, kind, max }) {
  const { tick, tooltip } = theme(colors);
  if (!rows.length) return <Frame title={title} summary="Nothing in view right now. Pan or zoom out to include more." />;
  return (
    <Frame title={title} summary={summary} note={note}>
      <ResponsiveContainer width="100%" height={36 + rows.length * 26}>
        <BarChart data={rows} layout="vertical" margin={{ top: 4, right: 16, bottom: 0, left: 8 }}>
          <XAxis type="number" tick={tick} stroke={colors.line} domain={[0, max ?? 'auto']} />
          <YAxis type="category" dataKey="name" tick={tick} stroke={colors.line} width={170} interval={0} />
          <Tooltip contentStyle={tooltip} cursor={{ fill: colors.line, fillOpacity: 0.3 }} formatter={(v, _n, p) => [p.payload.detail ?? `${v}${unit}`, '']} />
          {max === 100 && <ReferenceLine x={100} stroke={colors.mist} strokeDasharray="2 3" />}
          <Bar
            dataKey="value"
            isAnimationActive={false}
            cursor={onSelect && kind ? 'pointer' : undefined}
            onClick={(d) => kind && onSelect?.({ kind, item: d.payload?.item ?? d.item })}
          >
            {rows.map((r) => (
              <Cell key={r.key} fill={r.color} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </Frame>
  );
}

const short = (s, n = 26) => (s && s.length > n ? `${s.slice(0, n - 1)}…` : s);

function MarkerChart({ layer, statuses, bounds, imperial, colors, onSelect }) {
  if (layer === 'water') {
    const list = (statuses.water?.reservoirs?.items ?? []).filter((r) => inView(r, bounds));
    const rows = [...list]
      .sort((a, b) => b.capacity - a.capacity)
      .slice(0, 12)
      .map((r) => ({
        key: r.id,
        name: short(r.name),
        value: Math.round(r.percentFull),
        color: storageLevel(r.percentFull).color,
        detail: `${Math.round(r.percentFull)}% full`,
        item: r,
      }));
    const avg = list.length ? list.reduce((a, r) => a + r.percentFull, 0) / list.length : null;
    return (
      <Bars
        title="How full the largest reservoirs in view are"
        summary={avg !== null ? `${list.length} reservoirs in view, ${Math.round(avg)}% full on average.` : null}
        note="Sorted by size, biggest first. Click a bar to open its history."
        rows={rows}
        unit="%"
        max={100}
        colors={colors}
        onSelect={onSelect}
        kind="reservoir"
      />
    );
  }
  if (layer === 'fires') {
    const list = (statuses.fireIncidents?.items ?? []).filter((f) => inView(f, bounds) && f.acres);
    const rows = [...list]
      .sort((a, b) => b.acres - a.acres)
      .slice(0, 10)
      .map((f) => ({
        key: f.id,
        name: short(f.name),
        value: Math.round(f.acres),
        color: f.contained >= 100 ? '#9aa3ad' : '#ff6a3d',
        detail: `${Math.round(f.acres).toLocaleString()} acres${f.contained !== null && f.contained !== undefined ? `, ${f.contained}% contained` : ''}`,
        item: f,
      }));
    const total = list.reduce((a, f) => a + f.acres, 0);
    return (
      <Bars
        title="Largest fires in view"
        summary={list.length ? `${list.length} reported fires in view, ${Math.round(total).toLocaleString()} acres in all.` : null}
        note="Gray bars are fully contained. Click a bar for the fire’s details and wind."
        rows={rows}
        unit=" acres"
        colors={colors}
        onSelect={onSelect}
        kind="fire"
      />
    );
  }
  if (layer === 'air') {
    const list = (statuses.air?.items ?? []).filter((s) => inView(s, bounds));
    const rows = [...list]
      .sort((a, b) => b.aqi - a.aqi)
      .slice(0, 12)
      .map((s) => ({ key: s.id, name: short(s.name), value: Math.round(s.aqi), color: aqiLevel(s.aqi).color, detail: `AQI ${Math.round(s.aqi)} (${s.parameter})`, item: s }));
    return (
      <Bars
        title="Worst air in view right now"
        summary={list.length ? `${list.length} monitors in view; the worst reads AQI ${rows[0]?.value}.` : null}
        note="Measured AQI from ground monitors. Click a bar for that monitor’s past day."
        rows={rows}
        unit=""
        colors={colors}
        onSelect={onSelect}
        kind="air"
      />
    );
  }
  if (layer === 'snowpack') {
    const list = (statuses.snowpack?.items ?? []).filter((s) => inView(s, bounds));
    const rows = [...list]
      .filter((s) => s.sweIn > 0)
      .sort((a, b) => b.sweIn - a.sweIn)
      .slice(0, 12)
      .map((s) => {
        const v = imperial ? s.sweIn : s.sweIn * 25.4;
        return {
          key: s.id,
          name: short(s.name),
          value: Number(v.toFixed(1)),
          color: snowLevel(s.percentOfMedian).color,
          detail: `${v.toFixed(1)} ${imperial ? 'in' : 'mm'} of snow water${s.percentOfMedian !== null ? `, ${Math.round(s.percentOfMedian)}% of normal` : ''}`,
          item: s,
        };
      });
    return (
      <Bars
        title="Deepest snowpack in view"
        summary={list.length ? `${list.length} snow sites in view, ${rows.length} with snow on the ground.` : null}
        note="Snow water at each site; colors compare it with normal for the date. Click a bar to see the whole season."
        rows={rows}
        unit={imperial ? ' in' : ' mm'}
        colors={colors}
        onSelect={onSelect}
        kind="snow"
      />
    );
  }
  if (layer === 'alerts') {
    const types = statuses.alerts?.types ?? [];
    const rows = types.slice(0, 12).map((t) => ({ key: t.type, name: short(t.type, 30), value: t.count, color: t.color ?? alertColor(t.type), detail: `${t.count} area${t.count === 1 ? '' : 's'}` }));
    return (
      <Bars
        title="Alerts in view"
        summary={types.length ? `${types.reduce((a, t) => a + t.count, 0)} alert areas of ${types.length} kinds.` : null}
        note="Warnings first, then watches and advisories. Click inside an alert on the map to read it."
        rows={rows}
        unit=""
        colors={colors}
      />
    );
  }
  return null;
}

function QuakeChart({ statuses, bounds, colors, onSelect }) {
  const list = (statuses.quakes?.items ?? []).filter((q) => inView(q, bounds));
  const { tick, tooltip } = theme(colors);
  const rows = list.map((q) => ({ t: q.time, mag: q.mag, size: quakeRadius(q.mag) ** 2, color: quakeAge(q.time).color, item: q }));
  const big = list.reduce((a, q) => (!a || q.mag > a.mag ? q : a), null);
  return (
    <Frame
      title="Earthquakes in view, past week"
      summary={list.length ? `${list.length} quakes in view. Strongest: magnitude ${big.mag.toFixed(1)}, ${big.place}.` : 'No quakes in view this week.'}
      note="Each dot is a quake, placed by time and magnitude. Click one for details."
    >
      {rows.length > 0 && (
        <ResponsiveContainer width="100%" height={220}>
          <ScatterChart margin={{ top: 8, right: 8, bottom: 0, left: -12 }}>
            <XAxis dataKey="t" type="number" scale="time" domain={['dataMin', 'dataMax']} tick={tick} stroke={colors.line} tickFormatter={longDay} minTickGap={28} />
            <YAxis dataKey="mag" type="number" tick={tick} stroke={colors.line} domain={[0, 'auto']} />
            <ZAxis dataKey="size" range={[20, 500]} />
            <Tooltip
              contentStyle={tooltip}
              formatter={(v, name, p) => (name === 'mag' ? [`M${v.toFixed(1)}, ${p.payload.item.place}`, ''] : [null, null])}
              labelFormatter={() => ''}
            />
            <Scatter data={rows} isAnimationActive={false} cursor="pointer" onClick={(d) => onSelect?.({ kind: 'quake', item: d.payload?.item ?? d.item })}>
              {rows.map((r) => (
                <Cell key={r.item.id} fill={r.color} fillOpacity={0.8} stroke="rgba(0,0,0,0.5)" />
              ))}
            </Scatter>
          </ScatterChart>
        </ResponsiveContainer>
      )}
    </Frame>
  );
}

/** Picks the chart for the active layer. */
export default function LayerChart({ layer, focus, label, units, imperial, colors, statuses, bounds, oceanVar, onSelect }) {
  const common = { focus, label, units, imperial, colors };
  if (POINT_TITLES[layer]) return <PointChart kind={layer} {...common} />;
  if (layer === 'smoke') return <SmokeChart {...common} />;
  if (layer === 'ocean') return <OceanChart {...common} oceanVar={oceanVar} />;
  if (layer === 'drought') return <DroughtChart {...common} />;
  if (layer === 'quakes') return <QuakeChart statuses={statuses} bounds={bounds} colors={colors} onSelect={onSelect} />;
  if (layer === 'none') return <ProfileChart {...common} bounds={bounds} />;
  return <MarkerChart layer={layer} statuses={statuses} bounds={bounds} imperial={imperial} colors={colors} onSelect={onSelect} />;
}
