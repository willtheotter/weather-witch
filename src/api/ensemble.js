// Ensemble forecasts: every member of the ECMWF ensemble, so the app can
// show ranges and real probabilities instead of a single number.
import { om, OM_URL } from '../data/providers/openMeteo';
import { ENSEMBLE_MODEL, UNIT_SYSTEMS } from '../config.js';
import { hourlyMembersToDaily } from '../lib/ensemble.js';

const HOUR = 60 * 60 * 1000;
const coord = (n) => Math.round(n * 100) / 100;

/** Daily high, low and rain for each member, in the user's units. */
export async function getEnsembleDaily(place, unitSystem) {
  const common = {
    latitude: coord(place.latitude),
    longitude: coord(place.longitude),
    timezone: 'auto',
    models: ENSEMBLE_MODEL.id,
    forecast_days: ENSEMBLE_MODEL.days,
    ...UNIT_SYSTEMS[unitSystem].params,
  };
  try {
    const data = await om.ensemble.get(
      OM_URL.ensemble,
      { ...common, daily: ['temperature_2m_max', 'temperature_2m_min', 'precipitation_sum'] },
      { ttl: 3 * HOUR, timeout: 30000 }
    );
    if (data?.daily?.temperature_2m_max_member01) return data;
  } catch {
    // Fall through to hourly data and aggregate ourselves.
  }
  const hourly = await om.ensemble.get(
    OM_URL.ensemble,
    { ...common, hourly: ['temperature_2m', 'precipitation'] },
    { ttl: 3 * HOUR, timeout: 30000 }
  );
  return { ...hourly, daily: hourlyMembersToDaily(hourly.hourly) };
}

/** Hourly wind and humidity members (mph, %) for the Santa Ana outlook. */
export function getEnsembleWind(place) {
  return om.ensemble.get(
    OM_URL.ensemble,
    {
      latitude: coord(place.latitude),
      longitude: coord(place.longitude),
      timezone: 'auto',
      models: ENSEMBLE_MODEL.id,
      forecast_days: 10,
      hourly: ['wind_speed_10m', 'wind_gusts_10m', 'wind_direction_10m', 'relative_humidity_2m'],
      wind_speed_unit: 'mph',
    },
    { ttl: 3 * HOUR, timeout: 45000 }
  );
}

/** Hourly temperature from every member for the next 3 days, in the user's units (for the Data Deck's range band). */
export function getEnsembleHourly(lat, lon, unitSystem) {
  return om.ensemble.get(
    OM_URL.ensemble,
    {
      latitude: coord(lat),
      longitude: coord(lon),
      timezone: 'auto',
      models: ENSEMBLE_MODEL.id,
      forecast_days: 3,
      hourly: ['temperature_2m'],
      ...UNIT_SYSTEMS[unitSystem].params,
    },
    { ttl: 3 * HOUR, timeout: 30000 }
  );
}
