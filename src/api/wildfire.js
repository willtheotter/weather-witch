// Active wildfire incidents (US) and the weather at each fire.
import { getJSON } from './http.js';
import { om, OM_URL } from '../data/providers/openMeteo';
import { SOURCES, UNIT_SYSTEMS } from '../config.js';
import { haversineKm } from '../lib/geo.js';

const MINUTE = 60 * 1000;

const pick = (props, ...names) => {
  for (const n of names) if (props[n] !== undefined && props[n] !== null && props[n] !== '') return props[n];
  return null;
};

/** Normalizes an incident feature; field names differ between service versions. */
export function readIncident(feature) {
  const p = feature.properties ?? {};
  const [lon, lat] = feature.geometry?.coordinates ?? [];
  const discovered = pick(p, 'FireDiscoveryDateTime', 'attr_FireDiscoveryDateTime');
  return {
    id: String(pick(p, 'IrwinID', 'UniqueFireIdentifier', 'OBJECTID', 'GlobalID') ?? `${lat},${lon}`),
    name: pick(p, 'IncidentName', 'attr_IncidentName') ?? 'Unnamed fire',
    acres: Number(pick(p, 'IncidentSize', 'DailyAcres', 'CalculatedAcres', 'DiscoveryAcres')) || null,
    contained: pick(p, 'PercentContained', 'attr_PercentContained'),
    discovered: discovered ? new Date(typeof discovered === 'number' ? discovered : Date.parse(discovered)) : null,
    cause: pick(p, 'FireCause', 'FireCauseGeneral'),
    county: pick(p, 'POOCounty'),
    state: pick(p, 'POOState'),
    type: pick(p, 'IncidentTypeCategory'),
    latitude: lat,
    longitude: lon,
  };
}

/** Wildfires (not prescribed burns) within radiusKm, nearest first. */
export async function getActiveIncidents(place, radiusKm = 250) {
  const deg = radiusKm / 100;
  const data = await getJSON(
    SOURCES.fireIncidents,
    {
      where: '1=1',
      geometry: `${place.longitude - deg * 1.3},${place.latitude - deg},${place.longitude + deg * 1.3},${place.latitude + deg}`,
      geometryType: 'esriGeometryEnvelope',
      inSR: 4326,
      spatialRel: 'esriSpatialRelIntersects',
      outFields: '*',
      outSR: 4326,
      resultRecordCount: 500,
      f: 'geojson',
    },
    { ttl: 10 * MINUTE }
  );
  return (data.features ?? [])
    .map(readIncident)
    .filter((f) => Number.isFinite(f.latitude) && (!f.type || f.type === 'WF'))
    .map((f) => ({ ...f, distanceKm: haversineKm(place.latitude, place.longitude, f.latitude, f.longitude) }))
    .filter((f) => f.distanceKm <= radiusKm)
    .sort((a, b) => a.distanceKm - b.distanceKm);
}

/** Next 24 hours of wind, humidity and temperature at each fire (one request). */
export async function getFireWeather(points, unitSystem) {
  if (!points.length) return [];
  const data = await om.forecast.get(
    OM_URL.forecast,
    {
      latitude: points.map((p) => p.latitude.toFixed(3)),
      longitude: points.map((p) => p.longitude.toFixed(3)),
      timezone: 'auto',
      forecast_hours: 24,
      hourly: ['temperature_2m', 'relative_humidity_2m', 'wind_speed_10m', 'wind_direction_10m', 'wind_gusts_10m'],
      ...UNIT_SYSTEMS[unitSystem].params,
    },
    { ttl: 15 * MINUTE }
  );
  return Array.isArray(data) ? data : [data];
}

/** Hourly smoke (PM2.5) and AQI forecast for the next 4 days. */
export function getSmokeForecast(place) {
  return om.air.get(
    OM_URL.air,
    {
      latitude: place.latitude.toFixed(2),
      longitude: place.longitude.toFixed(2),
      timezone: 'auto',
      forecast_days: 4,
      hourly: ['pm2_5', 'us_aqi'],
    },
    { ttl: 30 * MINUTE }
  );
}
