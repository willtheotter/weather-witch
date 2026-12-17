// Environmental data: air composition, pollen, UV, soil water, rivers, ocean, CO2.
import { getJSON } from './http.js';
import { om, OM_URL } from '../data/providers/openMeteo';
import { BACKEND, UNIT_SYSTEMS } from '../config.js';

const MINUTE = 60 * 1000;
const at = (place) => ({ latitude: place.latitude.toFixed(2), longitude: place.longitude.toFixed(2) });

export const POLLEN_VARIABLES = ['alder_pollen', 'birch_pollen', 'grass_pollen', 'mugwort_pollen', 'olive_pollen', 'ragweed_pollen'];

/** Pollutants, UV and (in Europe) pollen, hourly for 5 days. */
export function getAirDetail(place) {
  return om.air.get(
    OM_URL.air,
    {
      ...at(place),
      timezone: 'auto',
      forecast_days: 5,
      hourly: [
        'us_aqi',
        'pm2_5',
        'pm10',
        'ozone',
        'nitrogen_dioxide',
        'sulphur_dioxide',
        'carbon_monoxide',
        'uv_index',
        ...POLLEN_VARIABLES,
      ],
    },
    { ttl: 30 * MINUTE }
  );
}

/** Soil moisture, evaporation demand and rain: last 30 days plus the next 7. */
export function getLandWater(place, unitSystem) {
  return om.forecast.get(
    OM_URL.forecast,
    {
      ...at(place),
      timezone: 'auto',
      past_days: 30,
      forecast_days: 7,
      hourly: ['soil_moisture_0_to_1cm', 'soil_moisture_9_to_27cm', 'vapour_pressure_deficit'],
      daily: ['precipitation_sum', 'et0_fao_evapotranspiration'],
      precipitation_unit: UNIT_SYSTEMS[unitSystem].params.precipitation_unit,
    },
    { ttl: 60 * MINUTE }
  );
}

/** Discharge of the nearest modeled river (GloFAS, about 5 km grid). */
export function getRiver(place) {
  return om.flood.get(
    OM_URL.flood,
    {
      ...at(place),
      past_days: 30,
      forecast_days: 30,
      daily: ['river_discharge', 'river_discharge_median', 'river_discharge_min', 'river_discharge_max'],
    },
    { ttl: 3 * 60 * MINUTE }
  );
}

/** Waves and sea temperature for coastal places; pastDays adds recent history. */
export function getMarine(place, unitSystem, { pastDays = 0 } = {}) {
  return om.marine.get(
    OM_URL.marine,
    {
      ...at(place),
      timezone: 'auto',
      forecast_days: 7,
      past_days: pastDays || undefined,
      hourly: ['wave_height', 'wave_period', 'swell_wave_height', 'sea_surface_temperature'],
      length_unit: unitSystem === 'imperial' ? 'imperial' : 'metric',
      temperature_unit: UNIT_SYSTEMS[unitSystem].params.temperature_unit,
    },
    { ttl: 60 * MINUTE }
  );
}

/** Monthly CO2 at Mauna Loa (NOAA GML), through the Worker. */
export async function getCo2() {
  if (!BACKEND) return null;
  return getJSON(`${BACKEND}/co2`, {}, { ttl: 24 * 60 * MINUTE, persist: true, retries: 1 });
}

/** Air quality over the last 90 days, hourly (for the Air view's history). */
export function getAirHistory(place) {
  return om.air.get(
    OM_URL.air,
    { ...at(place), timezone: 'auto', past_days: 90, forecast_days: 1, hourly: ['us_aqi', 'pm2_5'] },
    { ttl: 6 * 60 * MINUTE, timeout: 45000 }
  );
}
