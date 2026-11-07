// Time series and profiles for the chart under the map.
import { getJSON } from './http.js';
import { SOURCES, UNIT_SYSTEMS } from '../config.js';
import { haversineKm } from '../lib/geo.js';

const MINUTE = 60 * 1000;
const MARINE = 'https://marine-api.open-meteo.com/v1/marine';
const ELEVATION = 'https://api.open-meteo.com/v1/elevation';

/** Next 48 hours of the variables the map layers show, at one point, in the user's units. */
export function getPointSeries(lat, lon, units) {
  return getJSON(
    SOURCES.forecast,
    {
      latitude: lat.toFixed(3),
      longitude: lon.toFixed(3),
      timezone: 'auto',
      forecast_hours: 48,
      hourly: [
        'temperature_2m',
        'apparent_temperature',
        'precipitation',
        'precipitation_probability',
        'wind_speed_10m',
        'wind_gusts_10m',
        'relative_humidity_2m',
        'cloud_cover',
        'cloud_cover_low',
        'cloud_cover_high',
        'snowfall',
      ],
      ...UNIT_SYSTEMS[units].params,
    },
    { ttl: 15 * MINUTE }
  );
}

/** Next 5 days of waves and sea temperature at a point (null over land). */
export function getOceanSeries(lat, lon) {
  return getJSON(
    MARINE,
    {
      latitude: lat.toFixed(3),
      longitude: lon.toFixed(3),
      timezone: 'auto',
      forecast_days: 5,
      hourly: ['wave_height', 'sea_surface_temperature'],
    },
    { ttl: 30 * MINUTE }
  );
}

/** Ground elevation along a west–east line across the view, at one latitude. */
export async function getElevationProfile(lat, west, east, samples = 90) {
  const lons = Array.from({ length: samples }, (_, i) => west + ((east - west) * i) / (samples - 1));
  const data = await getJSON(
    ELEVATION,
    { latitude: lons.map(() => lat.toFixed(4)), longitude: lons.map((lon) => lon.toFixed(4)) },
    { ttl: 24 * 60 * MINUTE }
  );
  const heights = data?.elevation ?? [];
  return lons.map((lon, i) => ({
    lon,
    km: haversineKm(lat, west, lat, lon),
    meters: Number.isFinite(heights[i]) ? Math.max(heights[i], 0) : null,
  }));
}
