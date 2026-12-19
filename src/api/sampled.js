// Point-sampled forecast grids for the maps: fire danger (computed here from
// temperature, humidity and wind), ocean conditions, and temperature, smoke
// and snow depth. Each point costs one Open-Meteo call, so callers pass points
// on the snapped lattice (maps/lattice.js) and identical views share a cache.
import { om, OM_URL } from '../data/providers/openMeteo';
import { colorAt } from '../lib/colorScales.js';
import { sharedTemperature } from './sharedGrids.js';

const HOURS = 24;
// Grids cost one call per point, and the proxy pauses them when the day's
// budget runs low: no retry, and the map says so itself rather than the page.
const TTL = { ttl: 30 * 60 * 1000, timeout: 45000, retries: 0, optional: true };

async function fetchPoints(kind, points, hourly, extra = {}) {
  const data = await om[kind].get(
    OM_URL[kind],
    {
      latitude: points.map((p) => p.lat.toFixed(2)),
      longitude: points.map((p) => p.lon.toFixed(2)),
      hourly,
      forecast_days: 2,
      timezone: 'GMT',
      timeformat: 'unixtime',
      ...extra,
    },
    TTL
  );
  return Array.isArray(data) ? data : [data];
}

/** Lines every point up on the same next-24-hours window. */
function series(rows, compute) {
  const clock = rows.find((r) => r?.hourly?.time)?.hourly.time ?? [];
  const now = Date.now() / 1000 - 3600;
  const start = Math.max(0, clock.findIndex((t) => t >= now));
  const times = clock.slice(start, start + HOURS);
  const values = rows.map((r) => times.map((_, i) => compute(r?.hourly ?? {}, start + i)));
  return { times, values };
}

const at = (h, key, i) => {
  const v = h[key]?.[i];
  return Number.isFinite(v) ? v : null;
};

/**
 * Fosberg Fire Weather Index (0 to about 100): how fast fire could spread given
 * temperature (°F), relative humidity (%) and wind (mph). Above 50 is critical.
 */
export function fosberg(tempF, rh, windMph) {
  if (![tempF, rh, windMph].every(Number.isFinite)) return null;
  const h = Math.min(Math.max(rh, 0), 100);
  let m;
  if (h < 10) m = 0.03229 + 0.281073 * h - 0.000578 * h * tempF;
  else if (h <= 50) m = 2.22749 + 0.160107 * h - 0.01478 * tempF;
  else m = 21.0606 + 0.005565 * h * h - 0.00035 * h * tempF - 0.483199 * h;
  const r = Math.min(Math.max(m, 0), 30) / 30;
  const eta = 1 - 2 * r + 1.5 * r * r - 0.5 * r ** 3;
  return Math.max(0, (eta * Math.sqrt(1 + windMph * windMph)) / 0.3002);
}

const cToF = (c) => (c * 9) / 5 + 32;

export const SAMPLED = {
  fireDanger: {
    label: 'fire danger',
    async load(points) {
      const rows = await fetchPoints('forecast', points, ['temperature_2m', 'relative_humidity_2m', 'wind_speed_10m'], {
        temperature_unit: 'fahrenheit',
        wind_speed_unit: 'mph',
      });
      return series(rows, (h, i) => fosberg(at(h, 'temperature_2m', i), at(h, 'relative_humidity_2m', i), at(h, 'wind_speed_10m', i)));
    },
    stops: [
      { min: -Infinity, color: '#5fae5a', label: 'Low' },
      { min: 20, color: '#e8cf45', label: 'Moderate' },
      { min: 35, color: '#f0883a', label: 'High' },
      { min: 50, color: '#d6402b', label: 'Very high' },
      { min: 75, color: '#7a1fa2', label: 'Extreme' },
    ],
    describe: (v) => `Fire danger index ${Math.round(v)}`,
  },
  sst: {
    label: 'sea surface temperature',
    async load(points) {
      const rows = await fetchPoints('marine', points, ['sea_surface_temperature']);
      return series(rows, (h, i) => at(h, 'sea_surface_temperature', i));
    },
    // Celsius; labels convert.
    stops: [
      { min: -Infinity, color: '#3b4cc0' },
      { min: 5, color: '#5a8fd6' },
      { min: 10, color: '#7fc8d8' },
      { min: 15, color: '#a6d96a' },
      { min: 20, color: '#fdae61' },
      { min: 25, color: '#f46d43' },
      { min: 28, color: '#a50026' },
    ],
    unit: (imperial) => (imperial ? '°F' : '°C'),
    convert: (v, imperial) => (imperial ? cToF(v) : v),
    describe: (v, imperial) => `Sea surface ${Math.round(imperial ? cToF(v) : v)}${imperial ? '°F' : '°C'}`,
  },
  waves: {
    label: 'wave height',
    async load(points) {
      const rows = await fetchPoints('marine', points, ['wave_height']);
      return series(rows, (h, i) => at(h, 'wave_height', i));
    },
    // Meters; labels convert.
    stops: [
      { min: -Infinity, color: '#c6e5f2' },
      { min: 0.5, color: '#8fcde3' },
      { min: 1, color: '#4fa7c9' },
      { min: 2, color: '#2b6fb8' },
      { min: 3, color: '#5a3fa8' },
      { min: 5, color: '#a8327a' },
    ],
    unit: (imperial) => (imperial ? 'ft' : 'm'),
    convert: (v, imperial) => (imperial ? v * 3.28084 : v),
    describe: (v, imperial) => `Waves ${imperial ? (v * 3.28084).toFixed(1) : v.toFixed(1)} ${imperial ? 'ft' : 'm'}`,
  },
};

export function colorFor(stops, value) {
  let color = stops[0].color;
  for (const s of stops) if (value >= s.min) color = s.color;
  return color;
}

/** Legend rows like "10–15°C" for numeric stops, or the stop label when it has one. */
export function legendRows(kind, imperial, palette = 'standard') {
  const def = SAMPLED[kind];
  const stops = stopsFor(kind, palette);
  return stops.map((s, i) => {
    if (s.label) return { color: s.color, label: s.label };
    const next = stops[i + 1];
    const fmt = (v) => {
      const c = def.convert(v, imperial);
      return Number.isInteger(c) || c >= 10 ? Math.round(c) : c.toFixed(1);
    };
    const unit = def.unit(imperial);
    if (s.min === -Infinity) return { color: s.color, label: `Under ${fmt(next.min)} ${unit}` };
    if (!next) return { color: s.color, label: `${fmt(s.min)} ${unit} and up` };
    return { color: s.color, label: `${fmt(s.min)}–${fmt(next.min)} ${unit}` };
  });
}

const hexToRgb = (hex) => {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};

/** A color blended smoothly between the stops, as [r, g, b]. */
export function smoothColor(stops, value) {
  const anchors = stops.map((s, i) => {
    if (Number.isFinite(s.min)) return s.min;
    const a = stops[1]?.min ?? 0;
    const b = stops[2]?.min ?? a + 1;
    return a - (b - a);
  });
  if (value <= anchors[0]) return hexToRgb(stops[0].color);
  for (let i = 1; i < stops.length; i++) {
    if (value <= anchors[i]) {
      const t = (value - anchors[i - 1]) / (anchors[i] - anchors[i - 1]);
      const a = hexToRgb(stops[i - 1].color);
      const b = hexToRgb(stops[i].color);
      return a.map((c, k) => Math.round(c + (b[k] - c) * t));
    }
  }
  return hexToRgb(stops[stops.length - 1].color);
}

// Colorblind-safe versions (viridis family): they change in lightness as well as
// hue, so they still read for red-green colorblindness. Darker = more extreme
// for fire danger; dark-to-light = cold-to-warm for sea temperature.
const SAFE = {
  fireDanger: ['#fde725', '#5ec962', '#21918c', '#3b528b', '#440154'],
  sst: ['#440154', '#443983', '#31688e', '#21918c', '#35b779', '#90d743', '#fde725'],
};

/** The color stops for a layer in the chosen palette ("standard" or "safe"). */
export function stopsFor(kind, palette = 'standard') {
  const stops = SAMPLED[kind].stops;
  const safe = palette === 'safe' && SAFE[kind];
  return safe ? stops.map((s, i) => ({ ...s, color: safe[i] ?? s.color })) : stops;
}

// Forecast grids colored by the shared scales in lib/colorScales.js (which
// follow the colorblind-safe toggle). Values are metric: °C, µg/m³, m.
export const FORECAST_GRIDS = {
  temperature: {
    label: 'temperature',
    scale: 'temperature',
    async load(points) {
      // The Worker's shared grid first (no calls of our own), then a live lattice.
      const shared = await sharedTemperature(points);
      if (shared) return shared;
      try {
        const rows = await fetchPoints('forecast', points, ['temperature_2m']);
        return series(rows, (h, i) => at(h, 'temperature_2m', i));
      } catch (err) {
        // Live grids paused (the day's budget) or failing: a coarser shared grid beats none.
        const coarse = await sharedTemperature(points, { loose: true });
        if (coarse) return coarse;
        throw err;
      }
    },
  },
  smoke: {
    label: 'smoke',
    scale: 'smoke',
    async load(points) {
      const rows = await fetchPoints('air', points, ['pm2_5']);
      return series(rows, (h, i) => at(h, 'pm2_5', i));
    },
  },
  snow: {
    label: 'snow depth',
    scale: 'snow',
    async load(points) {
      const rows = await fetchPoints('forecast', points, ['snow_depth']);
      return series(rows, (h, i) => at(h, 'snow_depth', i));
    },
  },
};

/** Any map grid by kind: a FORECAST_GRIDS entry or a SAMPLED one. */
export const gridDef = (kind) => FORECAST_GRIDS[kind] ?? SAMPLED[kind];

/** value → [r, g, b, a (0–255)] or null (leave the cell clear), for a grid kind. */
export function gridColor(kind, palette = 'standard') {
  const scale = FORECAST_GRIDS[kind]?.scale;
  if (scale) {
    return (v) => {
      const c = v === null ? null : colorAt(scale, v);
      return c ? [c[0], c[1], c[2], Math.round(c[3] * 255)] : null;
    };
  }
  const stops = stopsFor(kind, palette);
  return (v) => (v === null ? null : [...smoothColor(stops, v), 165]);
}
