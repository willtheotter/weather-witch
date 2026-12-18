// Open-Meteo: forecast, geocoding, historical archive (ERA5), air quality
// (CAMS), ensembles, marine, flood (GloFAS), climate projections (CMIP6) and
// elevation. No key. Free for non-commercial use: under 10,000 calls a day,
// 5,000 an hour, 600 a minute. CC BY 4.0, attribution required.
//
// In production every request goes through the weather-witch-api Worker
// (/om/<host>/...), which caches at the edge so one upstream call serves
// every visitor asking for the same place. Without VITE_API_BASE the browser
// calls Open-Meteo directly.
import { ARCHIVE_LAG_DAYS, CLIMATE_START, COMPARE_MODELS, SOURCES } from '../../config.js';
import { addDays, isoDate } from '../../utils/format.js';
import { createProvider, DAY, HOUR, MINUTE, roundCoord } from './core/provider';
import { unitParams } from './core/units';
import type { Bounds, FetchOptions, LatLon, Params, UnitSystem } from './core/types';

// ---- Providers: one per Open-Meteo API, each with a TTL that fits how often it updates.

export const om = {
  // Models run hourly; 15 minutes keeps "now" fresh without wasting calls.
  forecast: createProvider('open-meteo-forecast', { ttl: 15 * MINUTE }),
  geocoding: createProvider('open-meteo-geocoding', { ttl: 30 * DAY, persist: true }),
  // ERA5 lags real time by ~5 days and doesn't change once published.
  archive: createProvider('open-meteo-archive', { ttl: DAY, timeout: 45000 }),
  // CAMS updates its forecast a couple of times a day; values are hourly.
  air: createProvider('open-meteo-air', { ttl: 30 * MINUTE }),
  ensemble: createProvider('open-meteo-ensemble', { ttl: 3 * HOUR, timeout: 30000 }),
  marine: createProvider('open-meteo-marine', { ttl: HOUR }),
  flood: createProvider('open-meteo-flood', { ttl: 6 * HOUR }),
  climate: createProvider('open-meteo-climate', { ttl: 30 * DAY, persist: true, timeout: 90000, retries: 1 }),
};

/** Endpoints (through the Worker when configured). */
export const OM_URL = {
  forecast: SOURCES.forecast,
  geocoding: SOURCES.geocoding,
  archive: SOURCES.archive,
  air: SOURCES.airQuality,
  ensemble: SOURCES.ensemble,
  marine: SOURCES.marine,
  flood: SOURCES.flood,
  climate: SOURCES.climate,
  elevation: SOURCES.elevation,
} as const;

// ---- Shapes (only the parts the app reads).

export type OMSeries = { time: Array<string | number> } & Record<string, Array<number | string | null>>;
export interface OMResponse {
  latitude: number;
  longitude: number;
  utc_offset_seconds?: number;
  timezone?: string;
  current?: Record<string, number | string | null>;
  hourly?: OMSeries;
  daily?: OMSeries;
  minutely_15?: OMSeries;
}
export interface Place extends LatLon {
  name: string;
  admin1?: string;
  country?: string;
  countryCode?: string;
}

/** Rounding coordinates lets nearby lookups share cached responses. */
const at = (p: LatLon) => ({ latitude: roundCoord(p.latitude), longitude: roundCoord(p.longitude) });

// ---- Requests.

export async function searchPlaces(query: string): Promise<Place[]> {
  if (!query || query.trim().length < 2) return [];
  const data = await om.geocoding.get<{ results?: Array<Record<string, string & number>> }>(OM_URL.geocoding, {
    name: query.trim(),
    count: 6,
    language: 'en',
    format: 'json',
  });
  return (data.results ?? []).map((r) => ({
    name: r.name,
    admin1: r.admin1,
    country: r.country,
    countryCode: r.country_code,
    latitude: r.latitude,
    longitude: r.longitude,
  }));
}

/** Current, hourly and 16-day forecast in the user's units. Kept on the device so it works offline. */
export function getForecast(place: LatLon, units: UnitSystem, options: FetchOptions = {}) {
  return om.forecast.get<OMResponse>(
    OM_URL.forecast,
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
      ...unitParams(units),
    },
    { persist: true, staleOk: true, ...options }
  );
}

/** Daily highs and rain from several independent models, for the confidence meter. */
export function getModelComparison(place: LatLon, units: UnitSystem) {
  return om.forecast.get<OMResponse>(
    OM_URL.forecast,
    {
      ...at(place),
      timezone: 'auto',
      forecast_days: 16,
      models: COMPARE_MODELS.map((m: { id: string }) => m.id),
      daily: ['temperature_2m_max', 'temperature_2m_min', 'precipitation_sum'],
      ...unitParams(units),
    },
    { ttl: 30 * MINUTE }
  );
}

/** US AQI and the main pollutants right now. */
export function getAirQuality(place: LatLon) {
  return om.air.get<OMResponse>(OM_URL.air, { ...at(place), timezone: 'auto', current: ['us_aqi', 'pm2_5', 'pm10', 'ozone'] });
}

export function getArchive(place: LatLon, startDate: string, endDate: string, units: UnitSystem) {
  return om.archive.get<OMResponse>(OM_URL.archive, {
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
    ...unitParams(units),
  });
}

/**
 * Every day since 1940 in fixed units (°C, mm, km/h), whatever the display
 * units. One large request, kept for a week on the device (the Worker rounds
 * the end date to the week so its cache key changes weekly too).
 */
export function getClimateRecord(place: LatLon) {
  const end = isoDate(addDays(new Date(), -ARCHIVE_LAG_DAYS));
  return om.archive.get<OMResponse>(
    OM_URL.archive,
    {
      ...at(place),
      timezone: 'auto',
      start_date: CLIMATE_START,
      end_date: end,
      daily: ['temperature_2m_max', 'temperature_2m_min', 'precipitation_sum', 'wind_gusts_10m_max', 'wind_direction_10m_dominant'],
    },
    // Upstream can take over a minute for 85 years of days, and a retry would
    // repeat that whole job, so wait longer and don't retry.
    { ttl: 7 * DAY, persist: true, timeout: 100000, retries: 0 }
  );
}

/** Recent daily rain (mm) to bridge the archive's lag for the rain-season tracker. */
export function getRecentPrecip(place: LatLon) {
  return om.forecast.get<OMResponse>(
    OM_URL.forecast,
    { ...at(place), timezone: 'auto', past_days: 14, forecast_days: 1, daily: ['precipitation_sum'] },
    { ttl: 30 * MINUTE }
  );
}

/** Current conditions at several points in one request (microclimate strip). */
export async function getPointsNow(points: LatLon[], units: UnitSystem) {
  const data = await om.forecast.get<OMResponse | OMResponse[]>(
    OM_URL.forecast,
    {
      latitude: points.map((p) => p.latitude),
      longitude: points.map((p) => p.longitude),
      timezone: 'auto',
      forecast_days: 1,
      current: ['temperature_2m', 'weather_code', 'is_day'],
      daily: ['temperature_2m_max', 'temperature_2m_min'],
      ...unitParams(units),
    },
    // Several places cost one call each, so the proxy may pause these to keep
    // forecasts working: don't retry a refusal, and don't call it an outage.
    { ttl: 10 * MINUTE, retries: 0, optional: true }
  );
  return Array.isArray(data) ? data : [data];
}

/** Ground elevation in meters (90 m terrain model), or null over open water or on a miss. */
export async function getElevation(lat: number, lon: number): Promise<number | null> {
  const data = await om.forecast.get<{ elevation?: number[] }>(
    OM_URL.elevation,
    { latitude: lat.toFixed(4), longitude: lon.toFixed(4) },
    { ttl: 30 * DAY }
  );
  const value = data?.elevation?.[0];
  return Number.isFinite(value) ? (value as number) : null;
}

/** Elevations for many points in one call (the API takes up to 100). */
export async function getElevations(points: LatLon[]): Promise<Array<number | null>> {
  const data = await om.forecast.get<{ elevation?: number[] }>(
    OM_URL.elevation,
    { latitude: points.map((p) => p.latitude.toFixed(3)), longitude: points.map((p) => p.longitude.toFixed(3)) },
    { ttl: 30 * DAY, retries: 0, optional: true }
  );
  return (data.elevation ?? []).map((v) => (Number.isFinite(v) ? v : null));
}

export interface Grid {
  south: number;
  west: number;
  dLat: number;
  dLon: number;
  size: number;
  values: Record<string, Float32Array[]>;
  times: Array<string | number | undefined>;
  utcOffsetSeconds: number;
}

type GridEndpoint = 'forecast' | 'air' | 'airQuality' | 'archive';

/**
 * Samples variables on a regular lat/lon grid covering `bounds`, for map
 * overlays. Values come back in metric (°C, mm, m, m/s, µg/m³) unless
 * `params` says otherwise.
 *  - hours: 0  -> one frame of current values
 *  - hours: n  -> n hourly forecast frames
 * Each grid point counts toward Open-Meteo's daily request limit.
 */
export async function getGrid(
  bounds: Bounds,
  {
    variables,
    endpoint = 'forecast',
    hours = 0,
    hourly = false,
    size = 12,
    params = {},
  }: { variables: string[]; endpoint?: GridEndpoint; hours?: number; hourly?: boolean; size?: number; params?: Params }
): Promise<Grid> {
  const { south, west, north, east } = bounds;
  const lats: string[] = [];
  const lons: string[] = [];
  const dLat = (north - south) / (size - 1);
  const dLon = (east - west) / (size - 1);
  for (let i = 0; i < size; i++) {
    for (let j = 0; j < size; j++) {
      lats.push((south + i * dLat).toFixed(2));
      lons.push((west + j * dLon).toFixed(2));
    }
  }
  const query: Params = { latitude: lats, longitude: lons, timeformat: 'unixtime', ...params };
  const isHourly = hourly || hours > 0;
  if (isHourly) {
    query.hourly = variables;
    if (hours) query.forecast_hours = hours;
  } else {
    query.current = variables;
  }
  const kind = endpoint === 'airQuality' ? 'air' : endpoint;
  const data = await om[kind].get<OMResponse | OMResponse[]>(OM_URL[kind], query, {
    ttl: kind === 'archive' ? DAY : 10 * MINUTE,
    timeout: 45000,
  });
  const rows = Array.isArray(data) ? data : [data];
  const frameCount = isHourly ? rows[0]?.hourly?.time?.length ?? 0 : 1;

  const values: Record<string, Float32Array[]> = {};
  for (const variable of variables) {
    const frames = Array.from({ length: frameCount }, () => new Float32Array(rows.length).fill(NaN));
    rows.forEach((row, k) => {
      if (isHourly) {
        (row.hourly?.[variable] ?? []).forEach((v, f) => {
          if (f < frameCount && typeof v === 'number') frames[f][k] = v;
        });
      } else {
        const v = row.current?.[variable];
        if (typeof v === 'number') frames[0][k] = v;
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
    times: isHourly ? rows[0]?.hourly?.time ?? [] : [rows[0]?.current?.time as number | undefined],
    utcOffsetSeconds: rows[0]?.utc_offset_seconds ?? 0,
  };
}

/** Wind components (m/s) on a grid, for the particle layer. */
export async function getWindGrid(bounds: Bounds, size = 12) {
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
export function getNowcast(place: LatLon, units: UnitSystem) {
  return om.forecast.get<OMResponse>(
    OM_URL.forecast,
    {
      ...at(place),
      timezone: 'auto',
      minutely_15: ['precipitation'],
      forecast_minutely_15: 12,
      past_minutely_15: 1,
      precipitation_unit: unitParams(units).precipitation_unit,
    },
    { ttl: 5 * MINUTE }
  );
}
