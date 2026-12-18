// Data Deck cards from Open-Meteo's marine and air-quality forecasts.
import { getOceanSeries } from '../../api/series.js';
import { getSmokeForecast } from '../../api/wildfire.js';
import { aqiLevel } from '../../api/air.js';
import { useAsync } from '../../hooks/useAsync.js';
import { round } from '../../utils/format.js';
import { Frame, TimeChart, dayHour, peak } from './Card.jsx';

// ---------- smoke: 4-day PM2.5 forecast ----------

export function SmokeChart({ focus, label, colors, mapTime, onHoverTime }) {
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
      title="Smoke"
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

export function OceanChart({ focus, label, imperial, oceanVar, colors, mapTime, onHoverTime }) {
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
      title={sst ? 'Sea temperature' : 'Waves'}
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

