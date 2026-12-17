// The chart under the map. Every layer gets one: a 48-hour forecast at the
// focus point for the weather layers, a ranked list of what's in view for the
// marker layers, a drought timeline, or a terrain profile for "Map only".
import { getElevationProfile, getOceanSeries, getPointSeries } from '../api/series.js';
import { getSmokeForecast } from '../api/wildfire.js';
import { getDroughtHistory } from '../api/history.js';
import { DROUGHT_LEVELS } from '../api/drought.js';
import { fosberg, stopsFor } from '../api/sampled.js';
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
import Chart from '../components/charts/Chart.jsx';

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

// "Now", to the minute, so a chart's shape (and its canvas) stays put between renders.
const nowMinute = () => Math.floor(Date.now() / 60000) * 60000;

/** The row nearest a time, for marking the hour the map shows. */
const nearestIndex = (rows, t) => {
  if (!t || !rows.length) return null;
  let best = 0;
  for (let i = 1; i < rows.length; i++) if (Math.abs(rows[i].t - t) < Math.abs(rows[best].t - t)) best = i;
  return best;
};

/**
 * An hourly chart under the map: time on x with day names at midnight, a
 * dotted "now", the map's hour marked in the accent color, and hovering moves
 * the map to that hour.
 */
function TimeChart({ title, rows, colors, mapTime, onHoverTime, tick = tickHour, format = dayHour, refs = {}, ...rest }) {
  const now = nowMinute();
  const inRange = rows.length && now >= rows[0].t && now <= rows.at(-1).t;
  return (
    <Chart
      title={title}
      rows={rows}
      height={200}
      colors={colors}
      x={{ type: 'time', key: 't', label: 'Time', tick, format: (r) => format(r.t), minGap: 40 }}
      refs={{ ...refs, vLines: [...(refs.vLines ?? []), ...(inRange ? [{ x: now, color: colors.mist, dash: [2, 3] }] : [])] }}
      highlight={nearestIndex(rows, mapTime)}
      highlightColor={colors.ember}
      onHover={onHoverTime ? (i) => onHoverTime(i === null ? null : (rows[i]?.t ?? null)) : undefined}
      {...rest}
    />
  );
}

function Frame({ title, summary, note, state, cards, children }) {
  return (
    <section className="layer-chart" aria-label={title}>
      <h3>{title}</h3>
      {cards?.length > 0 && (
        <dl className="stat-cards">
          {cards.map((c) => (
            <div key={c.label} className="stat-card">
              <dt>{c.label}</dt>
              <dd>
                <strong>{c.value}</strong>
                {c.sub && <span>{c.sub}</span>}
              </dd>
            </div>
          ))}
        </dl>
      )}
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

function PointChart({ kind, focus, label, units, imperial, colors, palette, mapTime, onHoverTime }) {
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
  const snowUnit = imperial ? 'in' : 'cm';
  const sum = (key) => rows.reduce((a, r) => a + (Number.isFinite(r[key]) ? r[key] : 0), 0);
  const avg = (key) => {
    const v = rows.map((r) => r[key]).filter(Number.isFinite);
    return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
  };
  const dangerStops = stopsFor('fireDanger', palette);
  const dangerLabel = (v) => [...dangerStops].reverse().find((st) => v >= st.min)?.label.toLowerCase();

  // Big numbers above the chart, plus a one-line summary below them.
  let cards = [];
  let summary = null;
  if (rows.length) {
    if (kind === 'rain') {
      const total = sum('precip');
      const likely = peak(rows, 'chance');
      cards = [
        { label: 'Rain, 48 hours', value: `${total.toFixed(imperial ? 2 : 1)} ${unit.precip}` },
        { label: 'Best chance', value: likely ? `${likely.chance}%` : '0%', sub: likely?.chance ? dayHour(likely.t) : null },
      ];
      summary = total >= 0.01 ? null : 'Little or no rain expected.';
    } else if (kind === 'wind') {
      const g = peak(rows, 'gust');
      cards = [
        { label: 'Average wind', value: `${round(avg('wind'))} ${unit.wind}` },
        { label: 'Strongest gust', value: g ? `${round(g.gust)} ${unit.wind}` : '—', sub: g ? dayHour(g.t) : null },
      ];
    } else if (kind === 'temperature') {
      const hi = peak(rows, 'temp');
      const lo = peak(rows, 'temp', Math.min);
      cards = [
        { label: 'High', value: hi ? `${round(hi.temp)}°` : '—', sub: hi ? dayHour(hi.t) : null },
        { label: 'Low', value: lo ? `${round(lo.temp)}°` : '—', sub: lo ? dayHour(lo.t) : null },
      ];
    } else if (kind === 'clouds') {
      const clear = peak(rows, 'cloud', Math.min);
      cards = [
        { label: 'Average cloud', value: `${round(avg('cloud'))}%` },
        { label: 'Clearest', value: clear ? `${clear.cloud}%` : '—', sub: clear ? dayHour(clear.t) : null },
      ];
    } else if (kind === 'fireDanger') {
      const d = peak(rows, 'danger');
      const risky = rows.filter((r) => r.danger >= 35).length;
      cards = [
        { label: 'Peak fire danger', value: d ? `${Math.round(d.danger)}` : '—', sub: d ? `${dangerLabel(d.danger)}, ${dayHour(d.t)}` : null },
        { label: 'Hours high or worse', value: `${risky}` },
      ];
    } else if (kind === 'snow') {
      const total = sum('snow');
      cards = [{ label: 'New snow, 48 hours', value: `${total.toFixed(1)} ${snowUnit}` }];
      summary = total > 0 ? null : 'No snow expected in the next 48 hours.';
    }
  }

  const dangerTop = Math.max(60, Math.ceil((peak(rows, 'danger')?.danger ?? 0) / 10) * 10);
  const fmt = (suffix, digits = 0) => (v) => `${round(v, digits)}${suffix}`;
  const chartTitle = `${POINT_TITLES[kind]} at ${label}, hour by hour for the next 48 hours`;
  const SPECS = {
    rain: {
      y: { min: 0, max: (hi) => Math.max(1, hi) },
      y2: { min: 0, max: 100, unit: '%' },
      series: [
        { key: 'precip', label: 'Rain', type: 'bars', color: '#4f93c9', format: (v) => `${v} ${unit.precip}` },
        { key: 'chance', label: 'Chance', type: 'line', axis: 'y2', color: colors.mist, width: 1.5, dash: [5, 4], format: fmt('%') },
      ],
    },
    wind: {
      y: { min: 0 },
      series: [
        { key: 'wind', label: 'Wind', type: 'area', color: '#4fa7c9', opacity: 0.3, width: 2, format: (v) => `${round(v)} ${unit.wind}` },
        { key: 'gust', label: 'Gusts', type: 'line', color: '#f0883a', width: 1.5, dash: [5, 4], format: (v) => `${round(v)} ${unit.wind}` },
      ],
    },
    temperature: {
      y: { min: (lo) => Math.floor(lo - 2), max: (hi) => Math.ceil(hi + 2), unit: '°' },
      series: [
        { key: 'temp', label: 'Temperature', type: 'area', color: colors.ember, opacity: 0.25, width: 2, base: 'min', format: fmt('°', 1) },
        { key: 'feels', label: 'Feels like', type: 'line', color: colors.mist, width: 1.5, dash: [5, 4], format: fmt('°', 1) },
      ],
    },
    clouds: {
      y: { min: 0, max: 100, unit: '%' },
      series: [
        { key: 'cloud', label: 'All clouds', type: 'area', color: '#9aa3ad', opacity: 0.35, width: 1.5, format: fmt('%') },
        { key: 'low', label: 'Low clouds and fog', type: 'line', color: '#4fa7c9', width: 1.5, format: fmt('%') },
        { key: 'high', label: 'High clouds', type: 'line', color: colors.mist, width: 1.5, dash: [5, 4], format: fmt('%') },
      ],
    },
    // The danger bands sit behind the curve, so its height reads as a level.
    fireDanger: {
      y: { min: 0, max: dangerTop },
      series: [{ key: 'danger', label: 'Fire danger', type: 'line', color: dangerStops[3].color, width: 2, format: (v) => `index ${Math.round(v)} (${dangerLabel(v)})` }],
      refs: {
        hBands: dangerStops.map((st, i) => ({
          from: Math.max(0, Number.isFinite(st.min) ? st.min : 0),
          to: Math.min(dangerTop, Number.isFinite(dangerStops[i + 1]?.min) ? dangerStops[i + 1].min : dangerTop),
          color: st.color,
          opacity: 0.14,
        })),
      },
    },
    snow: {
      y: { min: 0, max: (hi) => Math.max(0.5, hi) },
      series: [{ key: 'snow', label: 'Snowfall', type: 'bars', color: '#7fc8d8', format: (v) => `${v} ${snowUnit}` }],
    },
  };
  const spec = rows.length ? SPECS[kind] : null;

  return (
    <Frame
      title={`${POINT_TITLES[kind]} at ${label}, next 48 hours`}
      cards={cards}
      summary={summary}
      state={series}
      note="Hover the chart to move the map to that hour. Click anywhere on the map to chart a different spot."
    >
      {spec && <TimeChart title={chartTitle} rows={rows} colors={colors} mapTime={mapTime} onHoverTime={onHoverTime} {...spec} />}
    </Frame>
  );
}

// ---------- smoke: 4-day PM2.5 forecast ----------

function SmokeChart({ focus, label, colors, mapTime, onHoverTime }) {
  const smoke = useAsync(() => getSmokeForecast({ latitude: focus.lat, longitude: focus.lon }), [focus.lat, focus.lon]);
  const h = smoke.data?.hourly ?? {};
  const rows = (h.time ?? []).map((time, i) => ({ t: Date.parse(time), pm: h.pm2_5?.[i], aqi: h.us_aqi?.[i] }));
  const worst = peak(rows, 'pm');
  const cards = worst
    ? [
        { label: 'Worst smoke', value: `${round(worst.pm)} µg/m³`, sub: dayHour(worst.t) },
        { label: 'Worst AQI', value: Number.isFinite(worst.aqi) ? `${round(worst.aqi)}` : '—', sub: Number.isFinite(worst.aqi) ? aqiLevel(worst.aqi).label : undefined },
      ]
    : [];
  return (
    <Frame
      title={`Smoke at ${label}, next 4 days`}
      cards={cards}
      state={smoke}
      note="Modeled fine particles (PM2.5). The dashed line at 35 µg/m³ is where air becomes unhealthy for sensitive groups."
    >
      {rows.length > 1 && (
        <TimeChart
          title={`Modeled smoke (PM2.5) at ${label}, hour by hour for the next 4 days`}
          rows={rows}
          colors={colors}
          mapTime={mapTime}
          onHoverTime={onHoverTime}
          y={{ min: 0, max: (hi) => Math.max(40, Math.ceil(hi / 10) * 10) }}
          series={[{ key: 'pm', label: 'PM2.5', type: 'area', color: '#8f6b5a', opacity: 0.35, width: 2, format: (v) => `${round(v)} µg/m³` }]}
          refs={{ hLines: [{ y: 35, color: '#ff7e00', dash: [5, 4], label: '35 µg/m³' }] }}
        />
      )}
    </Frame>
  );
}

// ---------- ocean: 5 days at the focus point ----------

function OceanChart({ focus, label, imperial, oceanVar, colors, mapTime, onHoverTime }) {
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
  return (
    <Frame
      title={`${sst ? 'Sea surface temperature' : 'Wave height'} at ${label}, next 5 days`}
      cards={
        hasData && top && low
          ? [
              { label: sst ? 'Warmest' : 'Biggest waves', value: `${top.v.toFixed(sst ? 0 : 1)} ${unitLabel}`, sub: dayHour(top.t) },
              { label: sst ? 'Coolest' : 'Calmest', value: `${low.v.toFixed(sst ? 0 : 1)} ${unitLabel}`, sub: dayHour(low.t) },
            ]
          : []
      }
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
        <TimeChart
          title={`${sst ? 'Sea surface temperature' : 'Wave height'} at ${label}, hour by hour for the next 5 days`}
          rows={rows}
          colors={colors}
          mapTime={mapTime}
          onHoverTime={onHoverTime}
          y={sst ? { min: (lo) => Math.floor(lo - 1), max: (hi) => Math.ceil(hi + 1), unit: ` ${unitLabel}` } : { min: 0, unit: ` ${unitLabel}` }}
          series={[{ key: 'v', label: sst ? 'Sea surface' : 'Waves', type: 'area', color: '#2b6fb8', opacity: 0.3, width: 2, connect: true, base: sst ? 'min' : 0, format: (v) => `${v.toFixed(1)} ${unitLabel}` }]}
        />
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
        <Chart
          title={`Weekly share of ${history.data?.county ?? 'the county'} in each drought level`}
          rows={rows}
          height={200}
          colors={colors}
          x={{ type: 'time', key: 't', label: 'Week of', tick: year, format: (r) => r.date, minGap: 44 }}
          y={{ min: 0, max: 100, unit: '%' }}
          series={[1, 2, 3, 4].map((dm) => ({ key: `d${dm}`, label: `${DROUGHT_LEVELS[dm].label} or worse`, type: 'area', color: DROUGHT_LEVELS[dm].color, width: 0, opacity: 0.85, base: 0, format: (v) => `${Math.round(v)}%` }))}
        />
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
        <Chart
          title={`Elevation along a west-to-east line through ${label}`}
          rows={rows}
          height={200}
          colors={colors}
          x={{ type: 'number', key: 'x', label: `Distance from the left edge (${dUnit})`, tick: (v) => `${Math.round(v)} ${dUnit}`, format: (r) => `${Math.round(r.x)} ${dUnit}` }}
          y={{ min: 0, tick: (v) => Math.round(v).toLocaleString(), width: 52 }}
          series={[{ key: 'h', label: 'Elevation', type: 'area', color: '#b9a27d', opacity: 0.5, width: 2, connect: true, base: 0, format: (v) => `${Math.round(v).toLocaleString()} ${hUnit}` }]}
        />
      )}
    </Frame>
  );
}

// ---------- marker layers: ranked bars of what's in view ----------

/**
 * A ranked list of what's in view: each row a button (opens its card on the
 * map) with a bar for its value. HTML rather than canvas, so it reads and
 * tabs like any list.
 */
function Bars({ title, summary, note, rows, unit, onSelect, kind, max }) {
  if (!rows.length) return <Frame title={title} summary="Nothing in view right now. Pan or zoom out to include more." />;
  const top = max ?? Math.max(...rows.map((r) => r.value ?? 0), 1);
  const clickable = Boolean(onSelect && kind);
  return (
    <Frame title={title} summary={summary} note={note}>
      <ol className={`rank-bars${max === 100 ? ' rank-bars-percent' : ''}`}>
        {rows.map((r) => {
          const body = (
            <>
              <span className="rank-name">{r.name}</span>
              <span className="rank-track" aria-hidden="true">
                <span className="rank-fill" style={{ width: `${Math.max(1, Math.min(100, ((r.value ?? 0) / top) * 100))}%`, background: r.color }} />
              </span>
              <span className="rank-value">{r.detail ?? `${r.value}${unit ?? ''}`}</span>
            </>
          );
          return (
            <li key={r.key}>
              {clickable && r.item ? (
                <button type="button" className="rank-row" onClick={() => onSelect({ kind, item: r.item })}>
                  {body}
                </button>
              ) : (
                <div className="rank-row">{body}</div>
              )}
            </li>
          );
        })}
      </ol>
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
  const rows = list
    .map((q) => ({ t: q.time, mag: q.mag, size: Math.min(14, Math.max(3, quakeRadius(q.mag) * 0.7)), color: quakeAge(q.time).color, item: q }))
    .sort((a, b) => a.t - b.t);
  const big = list.reduce((a, q) => (!a || q.mag > a.mag ? q : a), null);
  return (
    <Frame
      title="Earthquakes in view, past week"
      summary={list.length ? `${list.length} quakes in view. Strongest: magnitude ${big.mag.toFixed(1)}, ${big.place}.` : 'No quakes in view this week.'}
      note="Each dot is a quake, placed by time and magnitude. Click one for details."
    >
      {rows.length > 0 && (
        <Chart
          title="Earthquakes in view over the past week, by time and magnitude"
          rows={rows}
          height={220}
          colors={colors}
          x={{ type: 'time', key: 't', label: 'Time', tick: longDay, format: (r) => `${dayHour(r.t)}, ${r.item.place}`, minGap: 56 }}
          y={{ min: 0, max: (hi) => Math.ceil(hi + 0.5) }}
          series={[{ key: 'mag', label: 'Magnitude', type: 'points', color: colors.ember, colorOf: (r) => r.color, sizeOf: (r) => r.size, format: (v) => `M${v.toFixed(1)}` }]}
          onSelect={onSelect ? (i) => rows[i] && onSelect({ kind: 'quake', item: rows[i].item }) : undefined}
        />
      )}
    </Frame>
  );
}

/** Picks the chart for the active layer. */
export default function LayerChart({ layer, focus, label, units, imperial, colors, statuses, bounds, oceanVar, onSelect, palette, mapTime, onHoverTime }) {
  const common = { focus, label, units, imperial, colors };
  if (POINT_TITLES[layer]) return <PointChart kind={layer} {...common} palette={palette} mapTime={mapTime} onHoverTime={onHoverTime} />;
  if (layer === 'smoke') return <SmokeChart {...common} mapTime={mapTime} onHoverTime={onHoverTime} />;
  if (layer === 'ocean') return <OceanChart {...common} oceanVar={oceanVar} mapTime={mapTime} onHoverTime={onHoverTime} />;
  if (layer === 'drought') return <DroughtChart {...common} />;
  if (layer === 'quakes') return <QuakeChart statuses={statuses} bounds={bounds} colors={colors} onSelect={onSelect} />;
  if (layer === 'none') return <ProfileChart {...common} bounds={bounds} />;
  return <MarkerChart layer={layer} statuses={statuses} bounds={bounds} imperial={imperial} colors={colors} onSelect={onSelect} />;
}
