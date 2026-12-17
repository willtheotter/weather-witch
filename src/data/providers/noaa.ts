// Other NOAA services the app reads directly (all public domain, no key):
// - CO-OPS Tides and Currents: tide stations and predictions
// - Climate Prediction Center: seasonal temperature and precipitation outlooks
// - National Water Prediction Service: river gauges with flood forecasts
import { createProvider, DAY, HOUR, MINUTE } from './core/provider';

export const TIDE_STATIONS = 'https://api.tidesandcurrents.noaa.gov/mdapi/prod/webapi/stations.json';
export const TIDE_DATA = 'https://api.tidesandcurrents.noaa.gov/api/prod/datagetter';
export const FLOOD_FORECASTS = 'https://mapservices.weather.noaa.gov/eventdriven/rest/services/water/riv_gauges/MapServer/15/query';

// Tide predictions are astronomical: they don't change once published.
export const noaaTides = createProvider('noaa-tides', { ttl: 6 * HOUR, retries: 1 });
// CPC issues outlooks monthly (mid-month Thursday).
export const noaaCpc = createProvider('noaa-cpc', { ttl: DAY, retries: 1 });
// River forecasts update every few hours; observations every 15 minutes.
export const noaaWater = createProvider('noaa-water', { ttl: 15 * MINUTE });
