// Central place for defaults, data sources and feature switches.

// When VITE_API_BASE points at the weather-witch-api Worker, Open-Meteo calls
// go through it (cached, and keyed for commercial use) and backend-only
// features switch on: AI readings, NOAA events, fire hotspots.
// Where data comes from: 'live' (the real APIs), 'mock' (recorded responses
// served by the dev server, mock/) or 'record' (live, and each answer saved as
// a recording). Mock is the default for `npm run dev` and tests, live for builds.
export const DATA_MODE = import.meta.env?.VITE_DATA_MODE || (import.meta.env?.PROD ? 'live' : 'mock');

const API_BASE = (import.meta.env?.VITE_API_BASE ?? '').replace(/\/$/, '');
export const BACKEND = API_BASE || null;
const openMeteo = (host, path) =>
  API_BASE ? `${API_BASE}/om/${host}${path}` : `https://${host}.open-meteo.com${path}`;

// Units live with the data adapters so they're defined once.
export { UNIT_SYSTEMS } from './data/providers/core/units';

export const SOURCES = {
  forecast: openMeteo('api', '/v1/forecast'),
  archive: openMeteo('archive-api', '/v1/archive'),
  geocoding: openMeteo('geocoding-api', '/v1/search'),
  airQuality: openMeteo('air-quality-api', '/v1/air-quality'),
  ensemble: openMeteo('ensemble-api', '/v1/ensemble'),
  marine: openMeteo('marine-api', '/v1/marine'),
  flood: openMeteo('flood-api', '/v1/flood'),
  climate: openMeteo('climate-api', '/v1/climate'),
  elevation: openMeteo('api', '/v1/elevation'),
  rainviewer: 'https://api.rainviewer.com/public/weather-maps.json',
  drought:
    'https://services5.arcgis.com/0OTVzJS4K09zlixn/arcgis/rest/services/USDM_current/FeatureServer/0/query',
  firePerimeterHistory:
    'https://services3.arcgis.com/T4QMspbfLg3qTGWY/arcgis/rest/services/WFIGS_Interagency_Perimeters/FeatureServer/0/query',
  cpcPrecipOutlook: 'https://mapservices.weather.noaa.gov/vector/rest/services/outlooks/cpc_sea_precip_outlk/MapServer/0/query',
  cpcTempOutlook: 'https://mapservices.weather.noaa.gov/vector/rest/services/outlooks/cpc_sea_temp_outlk/MapServer/0/query',
  fireIncidents:
    'https://services3.arcgis.com/T4QMspbfLg3qTGWY/arcgis/rest/services/WFIGS_Incident_Locations_Current/FeatureServer/0/query',
  firePerimeters:
    'https://services3.arcgis.com/T4QMspbfLg3qTGWY/arcgis/rest/services/WFIGS_Interagency_Perimeters_Current/FeatureServer/0/query',
};

// Forecast models compared for the confidence meter. Shorter-range models
// return nulls past their horizon (ICON about 7 days, GEM about 10).
export const COMPARE_MODELS = [
  { id: 'ecmwf_ifs025', label: 'European (ECMWF)' },
  { id: 'gfs_seamless', label: 'American (GFS)' },
  { id: 'icon_seamless', label: 'German (ICON)' },
  { id: 'gem_seamless', label: 'Canadian (GEM)' },
];

// Ensemble used for forecast ranges and probabilities (51 members, 15 days).
export const ENSEMBLE_MODEL = { id: 'ecmwf_ifs025', label: 'European (ECMWF) ensemble', days: 15 };

// The Open-Meteo archive (ERA5 reanalysis) lags real time by about five days.
export const ARCHIVE_LAG_DAYS = 6;
export const CLIMATE_START = '1940-01-01';
