// Central place for defaults, data sources and feature switches.

// When VITE_API_BASE points at the weather-witch-api Worker, Open-Meteo calls
// go through it (cached, and keyed for commercial use) and backend-only
// features switch on: AI readings, NOAA events, saved-place sync, fire hotspots.
const API_BASE = (import.meta.env?.VITE_API_BASE ?? '').replace(/\/$/, '');
export const BACKEND = API_BASE || null;
export const CLERK_KEY = import.meta.env?.VITE_CLERK_PUBLISHABLE_KEY || null;

const openMeteo = (host, path) =>
  API_BASE ? `${API_BASE}/om/${host}${path}` : `https://${host}.open-meteo.com${path}`;

export const DEFAULT_PLACE = {
  name: 'Los Angeles',
  admin1: 'California',
  country: 'United States',
  countryCode: 'US',
  latitude: 34.0522,
  longitude: -118.2437,
};

export const UNIT_SYSTEMS = {
  imperial: {
    params: { temperature_unit: 'fahrenheit', wind_speed_unit: 'mph', precipitation_unit: 'inch' },
    temp: '°F',
    wind: 'mph',
    precip: 'in',
    snow: 'in',
  },
  metric: {
    params: { temperature_unit: 'celsius', wind_speed_unit: 'kmh', precipitation_unit: 'mm' },
    temp: '°C',
    wind: 'km/h',
    precip: 'mm',
    snow: 'cm',
  },
};

export const SOURCES = {
  forecast: openMeteo('api', '/v1/forecast'),
  archive: openMeteo('archive-api', '/v1/archive'),
  geocoding: openMeteo('geocoding-api', '/v1/search'),
  airQuality: openMeteo('air-quality-api', '/v1/air-quality'),
  ensemble: openMeteo('ensemble-api', '/v1/ensemble'),
  marine: openMeteo('marine-api', '/v1/marine'),
  flood: openMeteo('flood-api', '/v1/flood'),
  nwsAlerts: 'https://api.weather.gov/alerts/active',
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
