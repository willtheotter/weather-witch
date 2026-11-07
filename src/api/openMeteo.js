import { getJSON } from './http.js';
import { ARCHIVE_LAG_DAYS, CLIMATE_START, COMPARE_MODELS, SOURCES, UNIT_SYSTEMS } from '../config.js';
import { addDays, isoDate } from '../utils/format.js';

const MINUTE = 60 * 1000;
const DAY = 24 * 60 * MINUTE;

// Rounding coordinates lets nearby lookups share cached responses.
const coord = (n) => Math.round(n * 100) / 100;
const at = (place) => ({ latitude: coord(place.latitude), longitude: coord(place.longitude) });

export async function searchPlaces(query) {
  if (!query || query.trim().length < 2) return [];
  const data = await getJSON(
    SOURCES.geocoding,
    { name: query.trim(), count: 6, language: 'en', format: 'json' },
    { ttl: DAY }
  );
  return (data.results ?? []).map((r) => ({
    name: r.name,
    admin1: r.admin1,
    country: r.country,
    countryCode: r.country_code,
    latitude: r.latitude,
    longitude: r.longitude,
  }));
}

export function getForecast(place, unitSystem) {
  return getJSON(
    SOURCES.forecast,
    {
      ...at(place),
      timezone: 'auto',
      forecast_days: 16,
      current: [
        'temperature_2m',
        'apparent_temperature',
        'relative_humidity_2m',
        'precipitation',
        'weather_code',
        'cloud_cover',
        'pressure_msl',
        'wind_speed_10m',
        'wind_direction_10m',
        'wind_gusts_10m',
        'is_day',
      ],
      hourly: [
        'temperature_2m',
        'apparent_temperature',
        'relative_humidity_2m',
        'precipitation_probability',
        'precipitation',
        'snowfall',
        'weather_code',
        'cloud_cover_low',
        'wind_speed_10m',
        'wind_direction_10m',
        'wind_gusts_10m',
      ],
      daily: [
        'weather_code',
        'temperature_2m_max',
        'temperature_2m_min',
        'precipitation_sum',
        'snowfall_sum',
        'precipitation_probability_max',
        'wind_speed_10m_max',
        'wind_gusts_10m_max',
        'wind_direction_10m_dominant',
        'uv_index_max',
        'sunrise',
        'sunset',
      ],
      ...UNIT_SYSTEMS[unitSystem].params,
    },
    { ttl: 5 * MINUTE, persist: true, staleOk: true }
  );
}

/** Daily highs and rain from several independent models, for the confidence meter. */
export function getModelComparison(place, unitSystem) {
  return getJSON(
    SOURCES.forecast,
    {
      ...at(place),
      timezone: 'auto',
      forecast_days: 16,
      models: COMPARE_MODELS.map((m) => m.id),
      daily: ['temperature_2m_max', 'temperature_2m_min', 'precipitation_sum'],
      ...UNIT_SYSTEMS[unitSystem].params,
    },
    { ttl: 30 * MINUTE }
  );
}

export function getAirQuality(place) {
  return getJSON(
    SOURCES.airQuality,
    { ...at(place), timezone: 'auto', current: ['us_aqi', 'pm2_5', 'pm10', 'ozone'] },
    { ttl: 15 * MINUTE }
  );
}

export function getArchive(place, startDate, endDate, unitSystem) {
  return getJSON(
    SOURCES.archive,
    {
      ...at(place),
      timezone: 'auto',
      start_date: startDate,
      end_date: endDate,
      daily: [
        'weather_code',
        'temperature_2m_max',
        'temperature_2m_min',
        'precipitation_sum',
        'wind_speed_10m_max',
        'wind_gusts_10m_max',
      ],
      ...UNIT_SYSTEMS[unitSystem].params,
    },
    { ttl: DAY }
  );
}

/**
 * Every day since 1940 in fixed units (°C, mm, km/h), whatever the display units. This is one
 * large request, so it is cached for a week in the browser, and for longer
 * at the Worker when VITE_API_BASE is set.
 */
export function getClimateRecord(place) {
  const end = isoDate(addDays(new Date(), -ARCHIVE_LAG_DAYS));
  return getJSON(
    SOURCES.archive,
    {
      ...at(place),
      timezone: 'auto',
      start_date: CLIMATE_START,
      end_date: end,
      daily: [
        'temperature_2m_max',
        'temperature_2m_min',
        'precipitation_sum',
        'wind_gusts_10m_max',
        'wind_direction_10m_dominant',
      ],
    },
    { ttl: 7 * DAY, persist: true, timeout: 60000 }
  );
}

/** Recent daily rain (mm) to bridge the archive's lag for the rain-season tracker. */
export function getRecentPrecip(place) {
  return getJSON(
    SOURCES.forecast,
    { ...at(place), timezone: 'auto', past_days: 14, forecast_days: 1, daily: ['precipitation_sum'] },
    { ttl: 30 * MINUTE }
  );
}

/** Current conditions at several points in one request (microclimate strip). */
export async function getPointsNow(points, unitSystem) {
  const data = await getJSON(
    SOURCES.forecast,
    {
      latitude: points.map((p) => p.latitude),
      longitude: points.map((p) => p.longitude),
      timezone: 'auto',
      forecast_days: 1,
      current: ['temperature_2m', 'weather_code', 'is_day'],
      daily: ['temperature_2m_max', 'temperature_2m_min'],
      ...UNIT_SYSTEMS[unitSystem].params,
    },
    { ttl: 10 * MINUTE }
  );
  return Array.isArray(data) ? data : [data];
}

/**
 * Samples variables on a regular lat/lon grid covering `bounds`, for map
 * overlays. Values come back in metric (°C, mm, m, m/s, µg/m³) unless
 * `params` says otherwise.
 *  - hours: 0  -> one frame of current values
 *  - hours: n  -> n hourly forecast frames
 * Returns { south, west, dLat, dLon, size, times, values: { [variable]: Float32Array[] } }.
 * Each grid point counts toward Open-Meteo's daily request limit.
 */
const GRID_SOURCES = { forecast: 'forecast', airQuality: 'airQuality', archive: 'archive' };

export async function getGrid(
  bounds,
  { variables, endpoint = 'forecast', hours = 0, hourly = false, size = 12, params = {} }
) {
  const { south, west, north, east } = bounds;
  const lats = [];
  const lons = [];
  const dLat = (north - south) / (size - 1);
  const dLon = (east - west) / (size - 1);
  for (let i = 0; i < size; i++) {
    for (let j = 0; j < size; j++) {
      lats.push((south + i * dLat).toFixed(2));
      lons.push((west + j * dLon).toFixed(2));
    }
  }
  const query = { latitude: lats, longitude: lons, timeformat: 'unixtime', ...params };
  const isHourly = hourly || hours > 0;
  if (isHourly) {
    query.hourly = variables;
    if (hours) query.forecast_hours = hours;
  } else {
    query.current = variables;
  }
  const base = SOURCES[GRID_SOURCES[endpoint] ?? 'forecast'];
  const data = await getJSON(base, query, { ttl: endpoint === 'archive' ? DAY : 10 * MINUTE, timeout: 45000 });
  const rows = Array.isArray(data) ? data : [data];
  const frameCount = isHourly ? rows[0]?.hourly?.time?.length ?? 0 : 1;

  const values = {};
  for (const variable of variables) {
    const frames = Array.from({ length: frameCount }, () => new Float32Array(rows.length).fill(NaN));
    rows.forEach((row, k) => {
      if (isHourly) {
        (row.hourly?.[variable] ?? []).forEach((v, f) => {
          if (f < frameCount && v !== null) frames[f][k] = v;
        });
      } else {
        const v = row.current?.[variable];
        if (v !== null && v !== undefined) frames[0][k] = v;
      }
    });
    values[variable] = frames;
  }
  return {
    south,
    west,
    dLat,
    dLon,
    size,
    values,
    times: isHourly ? rows[0]?.hourly?.time ?? [] : [rows[0]?.current?.time],
    utcOffsetSeconds: rows[0]?.utc_offset_seconds ?? 0,
  };
}

/** Wind components (m/s) on a grid, for the particle layer. */
export async function getWindGrid(bounds, size = 12) {
  const grid = await getGrid(bounds, {
    variables: ['wind_speed_10m', 'wind_direction_10m'],
    size,
    params: { wind_speed_unit: 'ms' },
  });
  const speed = grid.values.wind_speed_10m[0];
  const direction = grid.values.wind_direction_10m[0];
  const u = new Float32Array(speed.length);
  const v = new Float32Array(speed.length);
  for (let k = 0; k < speed.length; k++) {
    const s = Number.isNaN(speed[k]) ? 0 : speed[k];
    // Meteorological direction is where the wind comes FROM.
    const rad = ((Number.isNaN(direction[k]) ? 0 : direction[k]) * Math.PI) / 180;
    u[k] = -s * Math.sin(rad);
    v[k] = -s * Math.cos(rad);
  }
  return { south: grid.south, west: grid.west, dLat: grid.dLat, dLon: grid.dLon, size, u, v };
}

/**
 * Rain in 15-minute steps for the next 3 hours. Native 15-minute data covers
 * the US and central Europe; elsewhere Open-Meteo interpolates hourly models.
 */
export function getNowcast(place, unitSystem) {
  return getJSON(
    SOURCES.forecast,
    {
      ...at(place),
      timezone: 'auto',
      minutely_15: ['precipitation'],
      forecast_minutely_15: 12,
      past_minutely_15: 1,
      precipitation_unit: UNIT_SYSTEMS[unitSystem].params.precipitation_unit,
    },
    { ttl: 5 * MINUTE }
  );
}
