// Data Deck weather cards: the next 48 hours at the chosen point, all from
// one Open-Meteo request (getPointSeries is cached and shared, so six cards
// cost one call). Units follow the °F/°C toggle.
import { useMemo } from 'react';
import { getPointSeries } from '../../api/series.js';
import { getEnsembleHourly } from '../../api/ensemble.js';
import { fosberg, stopsFor } from '../../api/sampled.js';
import { TO_MPH } from '../../api/fireOutlook.js';
import { useAsync } from '../../hooks/useAsync.js';
import { UNIT_SYSTEMS } from '../../config.js';
import { compass, round } from '../../utils/format.js';
import { Empty, Frame, TimeChart, dayHour, nearestIndex, nowRow, peak } from './Card.jsx';
import { UV_LEVELS, dewFeel, ensembleRange, frontPassages, pressureTrend, uvLevel } from './weatherMath.js';

const toF = (v, imperial) => (imperial ? v : (v * 9) / 5 + 32);

/** The hourly rows every weather card reads. */
function usePointRows(focus, units, imperial) {
  const series = useAsync(() => getPointSeries(focus.lat, focus.lon, units), [focus.lat, focus.lon, units]);
  const rows = useMemo(() => {
    const h = series.data?.hourly ?? {};
    const mph = TO_MPH[UNIT_SYSTEMS[units]?.wind] ?? 1;
    return (h.time ?? []).map((time, i) => {
      const temp = h.temperature_2m?.[i];
      const wind = h.wind_speed_10m?.[i];
      const hpa = h.pressure_msl?.[i];
      return {
        time,
        t: Date.parse(time),
        temp,
        feels: h.apparent_temperature?.[i],
        precip: h.precipitation?.[i],
        chance: h.precipitation_probability?.[i],
        wind,
        gust: h.wind_gusts_10m?.[i],
        dir: h.wind_direction_10m?.[i],
        hpa,
        // Inches of mercury for °F readers, as US forecasts give it.
        pressure: Number.isFinite(hpa) ? (imperial ? hpa * 0.02953 : hpa) : null,
        humidity: h.relative_humidity_2m?.[i],
        dew: h.dew_point_2m?.[i],
        cloud: h.cloud_cover?.[i],
        low: h.cloud_cover_low?.[i],
        high: h.cloud_cover_high?.[i],
        uv: h.uv_index?.[i],
        snow: h.snowfall?.[i],
        danger: fosberg(toF(temp, imperial), h.relative_humidity_2m?.[i], wind * mph),
      };
    });
  }, [series.data, units, imperial]);
  return { rows, state: series };
}

const fmt = (suffix, digits = 0) => (v) => `${round(v, digits)}${suffix}`;
const has = (rows, key) => rows.some((r) => Number.isFinite(r[key]));
const sum = (rows, key) => rows.reduce((a, r) => a + (Number.isFinite(r[key]) ? r[key] : 0), 0);
const avg = (rows, key) => {
  const v = rows.map((r) => r[key]).filter(Number.isFinite);
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
};
const at = (label) => `at ${label}, hour by hour for the next 48 hours`;

// ---------- temperature, with the ensemble's range ----------

export function TemperatureCard({ focus, label, units, imperial, colors, mapTime, onHoverTime }) {
  const { rows, state } = usePointRows(focus, units, imperial);
  const ens = useAsync(() => getEnsembleHourly(focus.lat, focus.lon, units).catch(() => null), [focus.lat, focus.lon, units]);
  const range = useMemo(() => ensembleRange(ens.data?.hourly), [ens.data]);
  const data = rows.map((r) => ({ ...r, lo: range[r.time]?.[0] ?? null, hi: range[r.time]?.[1] ?? null }));
  const now = nowRow(rows);
  const hi = peak(rows, 'temp');
  const lo = peak(rows, 'temp', Math.min);
  const banded = data.some((r) => r.hi !== null);
  const widest = banded ? Math.max(...data.filter((r) => r.hi !== null).map((r) => r.hi - r.lo)) : null;
  const note =
    hi && lo
      ? `Warmest ${round(hi.temp)}° ${dayHour(hi.t)}; coldest ${round(lo.temp)}° ${dayHour(lo.t)}.${widest !== null ? (widest >= (imperial ? 9 : 5) ? ' The models disagree by a fair bit, so hold that loosely.' : ' The models agree closely.') : ''}`
      : null;
  return (
    <Frame
      title="Temperature"
      cards={now ? [{ label: 'now', value: `${round(now.temp)}${UNIT_SYSTEMS[units].temp}`, sub: `feels like ${round(now.feels)}°` }, { label: 'High', value: `${round(hi.temp)}°` }, { label: 'Low', value: `${round(lo.temp)}°` }] : []}
      summary={note}
      state={state}
      note={banded ? 'The shaded band is where 8 in 10 runs of the European ensemble land.' : null}
    >
      {rows.length > 0 && (
        <TimeChart
          title={`Temperature and feels-like ${at(label)}`}
          rows={data}
          colors={colors}
          mapTime={mapTime}
          onHoverTime={onHoverTime}
          y={{ min: (l) => Math.floor(l - 2), max: (h) => Math.ceil(h + 2), unit: '°' }}
          series={[
            ...(banded ? [{ key: 'hi', lowKey: 'lo', label: 'Likely range', type: 'band', color: colors.ember, opacity: 0.24, format: fmt('°') }] : []),
            { key: 'temp', label: 'Temperature', type: 'line', color: colors.ember, width: 2, format: fmt('°', 1) },
            { key: 'feels', label: 'Feels like', type: 'line', color: colors.mist, width: 1.5, dash: [5, 4], format: fmt('°', 1) },
          ]}
        />
      )}
    </Frame>
  );
}

// ---------- precipitation ----------

export function PrecipCard({ focus, label, units, imperial, colors, mapTime, onHoverTime }) {
  const { rows, state } = usePointRows(focus, units, imperial);
  const unit = UNIT_SYSTEMS[units].precip;
  const total = sum(rows, 'precip');
  const likely = peak(rows, 'chance');
  const now = nowRow(rows);
  const wet = rows.find((r) => r.chance >= 50 && r.t >= Date.now());
  const note = !rows.length ? null : wet ? `Rain likely from about ${dayHour(wet.t)}; ${total.toFixed(imperial ? 2 : 1)} ${unit} in all.` : likely?.chance >= 20 ? `A chance of showers, best around ${dayHour(likely.t)} (${likely.chance}%).` : 'Dry for the next two days.';
  return (
    <Frame
      title="Rain and snow"
      cards={now ? [{ label: 'chance this hour', value: `${now.chance ?? 0}%` }, { label: 'Total, 48 hours', value: `${total.toFixed(imperial ? 2 : 1)} ${unit}` }, { label: 'Best chance', value: `${likely?.chance ?? 0}%`, sub: likely?.chance ? dayHour(likely.t) : null }] : []}
      summary={note}
      state={state}
    >
      {rows.length > 0 && (
        <TimeChart
          title={`Precipitation amount and chance ${at(label)}`}
          rows={rows}
          colors={colors}
          mapTime={mapTime}
          onHoverTime={onHoverTime}
          y={{ min: 0, max: (h) => Math.max(imperial ? 0.1 : 2, h) }}
          y2={{ min: 0, max: 100, unit: '%' }}
          series={[
            { key: 'precip', label: 'Amount', type: 'bars', color: '#4f93c9', format: (v) => `${v} ${unit}` },
            { key: 'chance', label: 'Chance', type: 'line', axis: 'y2', color: colors.mist, width: 1.5, dash: [5, 4], format: fmt('%') },
          ]}
        />
      )}
    </Frame>
  );
}

// ---------- wind, with direction arrows ----------

/** Arrows pointing where the wind blows to, every 6 hours; a strip under the chart. */
function WindArrows({ rows }) {
  const picks = rows.filter((r, i) => i % 6 === 0 && Number.isFinite(r.dir));
  return (
    <ol className="wind-arrows" aria-label="Wind direction every 6 hours">
      {picks.map((r) => (
        <li key={r.t}>
          <span className="wind-arrow" aria-hidden="true" style={{ transform: `rotate(${r.dir + 180}deg)` }}>
            ↑
          </span>
          <span className="wind-arrow-label">
            {compass(r.dir)}
            <small>{dayHour(r.t)}</small>
          </span>
        </li>
      ))}
    </ol>
  );
}

export function WindCard({ focus, label, units, imperial, colors, mapTime, onHoverTime }) {
  const { rows, state } = usePointRows(focus, units, imperial);
  const w = UNIT_SYSTEMS[units].wind;
  const now = nowRow(rows);
  const g = peak(rows, 'gust');
  const strong = imperial ? 30 : 50;
  const note = g ? (g.gust >= strong ? `Gusty: up to ${round(g.gust)} ${w} around ${dayHour(g.t)}. Secure loose things.` : `Breezes average ${round(avg(rows, 'wind'))} ${w}, gusting to ${round(g.gust)}.`) : null;
  return (
    <Frame
      title="Wind"
      cards={now ? [{ label: `now, from the ${compass(now.dir)}`, value: `${round(now.wind)} ${w}`, sub: `gusts ${round(now.gust)}` }, { label: 'Strongest gust', value: `${round(g.gust)} ${w}`, sub: dayHour(g.t) }] : []}
      summary={note}
      state={state}
    >
      {rows.length > 0 && (
        <>
          <TimeChart
            title={`Wind speed and gusts ${at(label)}`}
            rows={rows}
            colors={colors}
            mapTime={mapTime}
            onHoverTime={onHoverTime}
            y={{ min: 0 }}
            series={[
              { key: 'wind', label: 'Wind', type: 'area', color: '#4fa7c9', opacity: 0.3, width: 2, format: (v, r) => `${round(v)} ${w}${Number.isFinite(r?.dir) ? ` from the ${compass(r.dir)}` : ''}` },
              { key: 'gust', label: 'Gusts', type: 'line', color: '#f0883a', width: 1.5, dash: [5, 4], format: (v) => `${round(v)} ${w}` },
            ]}
          />
          <WindArrows rows={rows} />
        </>
      )}
    </Frame>
  );
}

// ---------- pressure, with likely front passages ----------

export function PressureCard({ focus, label, units, imperial, colors, mapTime, onHoverTime }) {
  const { rows, state } = usePointRows(focus, units, imperial);
  const i = nearestIndex(rows, Date.now());
  const trend = i === null ? null : pressureTrend(rows, i);
  const fronts = useMemo(() => frontPassages(rows), [rows]);
  const unit = imperial ? 'inHg' : 'hPa';
  const show = (v) => (imperial ? v.toFixed(2) : Math.round(v));
  const now = rows[i];
  const next = fronts.find((f) => f.t > Date.now());
  const note = !rows.length
    ? null
    : next
      ? `Pressure bottoms out around ${dayHour(next.t)}, then climbs${next.windShift ? ' as the wind shifts' : ''}: a front likely passes then.`
      : trend?.word === 'falling'
        ? 'Pressure is falling: unsettled weather may be on the way.'
        : trend?.word === 'rising'
          ? 'Pressure is rising: settling, often clearing, weather.'
          : 'Pressure is steady: no big change in the weather pattern.';
  return (
    <Frame
      title="Pressure"
      cards={now?.pressure ? [{ label: `now, ${trend?.word ?? 'steady'}`, value: `${show(now.pressure)} ${unit}` }, ...(fronts.length ? [{ label: 'Likely front', value: dayHour(fronts[0].t) }] : [])] : []}
      summary={note}
      state={state}
      note="Sea-level pressure. A dip followed by a rise, often with a wind shift, marks a front going by."
    >
      {has(rows, 'pressure') && (
        <TimeChart
          title={`Sea-level pressure ${at(label)}`}
          rows={rows}
          colors={colors}
          mapTime={mapTime}
          onHoverTime={onHoverTime}
          y={{ min: (l) => (imperial ? l - 0.05 : Math.floor(l - 2)), max: (h) => (imperial ? h + 0.05 : Math.ceil(h + 2)), tick: (v) => show(v), width: imperial ? 48 : 44 }}
          series={[{ key: 'pressure', label: 'Pressure', type: 'line', color: '#b49cf0', width: 2, format: (v) => `${show(v)} ${unit}` }]}
          refs={{ vLines: fronts.map((f) => ({ x: f.t, color: '#5aa9ff', dash: [6, 3], label: 'Front' })) }}
        />
      )}
    </Frame>
  );
}

// ---------- humidity and dew point ----------

export function HumidityCard({ focus, label, units, imperial, colors, mapTime, onHoverTime }) {
  const { rows, state } = usePointRows(focus, units, imperial);
  const now = nowRow(rows);
  const muggiest = peak(rows, 'dew');
  const feel = now ? dewFeel(toF(now.dew, imperial)) : null;
  const later = muggiest ? dewFeel(toF(muggiest.dew, imperial)) : null;
  const note = feel ? `It feels ${feel} now${later && later !== feel && muggiest.t > Date.now() ? `, ${later} by ${dayHour(muggiest.t)}` : ''}. Dew point, not humidity, is what you feel.` : null;
  return (
    <Frame
      title="Humidity and dew point"
      cards={now ? [{ label: 'dew point now', value: `${round(now.dew)}°`, sub: `humidity ${round(now.humidity)}%` }] : []}
      summary={note}
      state={state}
    >
      {rows.length > 0 && (
        <TimeChart
          title={`Dew point and relative humidity ${at(label)}`}
          rows={rows}
          colors={colors}
          mapTime={mapTime}
          onHoverTime={onHoverTime}
          y={{ min: (l) => Math.floor(l - 2), max: (h) => Math.ceil(h + 2), unit: '°' }}
          y2={{ min: 0, max: 100, unit: '%' }}
          series={[
            { key: 'dew', label: 'Dew point', type: 'area', color: '#3fc4a0', opacity: 0.25, width: 2, base: 'min', format: fmt('°') },
            { key: 'humidity', label: 'Humidity', type: 'line', axis: 'y2', color: colors.mist, width: 1.5, dash: [5, 4], format: fmt('%') },
          ]}
        />
      )}
    </Frame>
  );
}

// ---------- clouds ----------

export function CloudsCard({ focus, label, units, imperial, colors, mapTime, onHoverTime }) {
  const { rows, state } = usePointRows(focus, units, imperial);
  const now = nowRow(rows);
  const clear = peak(
    rows.filter((r) => r.t > Date.now()),
    'cloud',
    Math.min
  );
  const note = clear ? (clear.cloud <= 25 ? `Clearest around ${dayHour(clear.t)}, with ${clear.cloud}% cover.` : `Mostly cloudy; the best break is around ${dayHour(clear.t)} (${clear.cloud}%).`) : null;
  return (
    <Frame title="Cloud cover" cards={now ? [{ label: 'covered now', value: `${now.cloud}%` }, { label: 'Average', value: `${round(avg(rows, 'cloud'))}%` }] : []} summary={note} state={state}>
      {rows.length > 0 && (
        <TimeChart
          title={`Cloud cover ${at(label)}`}
          rows={rows}
          colors={colors}
          mapTime={mapTime}
          onHoverTime={onHoverTime}
          y={{ min: 0, max: 100, unit: '%' }}
          series={[
            { key: 'cloud', label: 'All clouds', type: 'area', color: '#9aa3ad', opacity: 0.35, width: 1.5, format: fmt('%') },
            { key: 'low', label: 'Low clouds and fog', type: 'line', color: '#4fa7c9', width: 1.5, format: fmt('%') },
            { key: 'high', label: 'High clouds', type: 'line', color: colors.mist, width: 1.5, dash: [5, 4], format: fmt('%') },
          ]}
        />
      )}
    </Frame>
  );
}

// ---------- UV ----------

export function UvCard({ focus, label, units, imperial, colors, mapTime, onHoverTime }) {
  const { rows, state } = usePointRows(focus, units, imperial);
  const now = nowRow(rows);
  const top = peak(rows, 'uv');
  const strong = rows.filter((r) => r.uv >= 3 && r.t >= Date.now());
  const note = !top ? null : top.uv < 3 ? 'The sun stays gentle: no protection needed.' : `Cover up ${strong.length ? `from about ${dayHour(strong[0].t)}` : 'around midday'}: UV reaches ${round(top.uv)} (${uvLevel(top.uv).label.toLowerCase()}).`;
  return (
    <Frame title="UV index" cards={now ? [{ label: `now, ${uvLevel(now.uv ?? 0).label.toLowerCase()}`, value: `${round(now.uv ?? 0)}` }, { label: 'Peak', value: `${round(top.uv)}`, sub: dayHour(top.t) }] : []} summary={note} state={state}>
      {has(rows, 'uv') ? (
        <TimeChart
          title={`UV index ${at(label)}`}
          rows={rows}
          colors={colors}
          mapTime={mapTime}
          onHoverTime={onHoverTime}
          y={{ min: 0, max: (h) => Math.max(9, Math.ceil(h + 1)) }}
          series={[{ key: 'uv', label: 'UV index', type: 'bars', color: '#e5c84a', colorOf: (r) => uvLevel(r.uv ?? 0).color, format: (v) => `${round(v, 1)} (${uvLevel(v).label.toLowerCase()})` }]}
          refs={{ hLines: UV_LEVELS.slice(1, 4).map((l) => ({ y: l.min, color: l.color, dash: [3, 4], label: l.label })) }}
        />
      ) : (
        !state.loading && <Empty>No UV forecast here.</Empty>
      )}
    </Frame>
  );
}

// ---------- snow ----------

export function SnowCard({ focus, label, units, imperial, colors, mapTime, onHoverTime }) {
  const { rows, state } = usePointRows(focus, units, imperial);
  const unit = imperial ? 'in' : 'cm';
  const total = sum(rows, 'snow');
  const first = rows.find((r) => r.snow > 0 && r.t >= Date.now());
  return (
    <Frame
      title="Snowfall"
      cards={rows.length ? [{ label: 'new snow, 48 hours', value: `${total.toFixed(1)} ${unit}` }] : []}
      summary={rows.length ? (total > 0 ? `Snow from about ${dayHour(first?.t ?? rows[0].t)}.` : 'No snow expected in the next 48 hours.') : null}
      state={state}
    >
      {rows.length > 0 && (
        <TimeChart
          title={`Snowfall ${at(label)}`}
          rows={rows}
          colors={colors}
          mapTime={mapTime}
          onHoverTime={onHoverTime}
          y={{ min: 0, max: (h) => Math.max(0.5, h) }}
          series={[{ key: 'snow', label: 'Snowfall', type: 'bars', color: '#7fc8d8', format: (v) => `${v} ${unit}` }]}
        />
      )}
    </Frame>
  );
}

// ---------- fire danger ----------

export function FireDangerCard({ focus, label, units, imperial, colors, palette, mapTime, onHoverTime }) {
  const { rows, state } = usePointRows(focus, units, imperial);
  const stops = stopsFor('fireDanger', palette);
  const name = (v) => [...stops].reverse().find((st) => v >= st.min)?.label.toLowerCase();
  const d = peak(rows, 'danger');
  const now = nowRow(rows);
  const top = Math.max(60, Math.ceil((d?.danger ?? 0) / 10) * 10);
  const risky = rows.filter((r) => r.danger >= 35).length;
  return (
    <Frame
      title="Fire danger"
      cards={now ? [{ label: `now, ${name(now.danger)}`, value: `${Math.round(now.danger)}` }, { label: 'Peak', value: `${Math.round(d.danger)}`, sub: dayHour(d.t) }, { label: 'Hours high or worse', value: `${risky}` }] : []}
      summary={d ? (risky ? `Dry, windy hours ahead: ${risky} of them rate high or worse. Avoid sparks outdoors.` : `Peaks ${name(d.danger)} around ${dayHour(d.t)}.`) : null}
      state={state}
      note="Fosberg fire weather index, from temperature, humidity and wind (not fuels)."
    >
      {rows.length > 0 && (
        <TimeChart
          title={`Fire danger index ${at(label)}`}
          rows={rows}
          colors={colors}
          mapTime={mapTime}
          onHoverTime={onHoverTime}
          y={{ min: 0, max: top }}
          series={[{ key: 'danger', label: 'Fire danger', type: 'line', color: stops[3].color, width: 2, format: (v) => `index ${Math.round(v)} (${name(v)})` }]}
          refs={{
            hBands: stops.map((st, k) => ({
              from: Math.max(0, Number.isFinite(st.min) ? st.min : 0),
              to: Math.min(top, Number.isFinite(stops[k + 1]?.min) ? stops[k + 1].min : top),
              color: st.color,
              opacity: 0.14,
            })),
          }}
        />
      )}
    </Frame>
  );
}
