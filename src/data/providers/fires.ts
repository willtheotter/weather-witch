// Wildfire data.
//
// NASA FIRMS: satellite heat detections (VIIRS, near real time). Needs a
// free MAP_KEY (5,000 transactions per 10 minutes), so the browser asks the
// API Worker's /fires/hotspots, which holds the key and caches 15 minutes.
//
// NIFC WFIGS (National Interagency Fire Center, ArcGIS feature services):
// current fire perimeters, current incident points, and past perimeters.
// Official, public, no key.
import { BACKEND, SOURCES } from '../../config.js';
import { createProvider, DAY, MINUTE } from './core/provider';
import type { Bounds, LatLon } from './core/types';

// Satellite passes come every few hours; 15 minutes catches each new one.
export const firms = createProvider('nasa-firms', { ttl: 15 * MINUTE, retries: 1 });
// Incident reports and perimeters are updated through the day.
export const wfigs = createProvider('nifc-wfigs', { ttl: 10 * MINUTE });

export const WFIGS = {
  perimeters: SOURCES.firePerimeters as string,
  incidents: SOURCES.fireIncidents as string,
  history: SOURCES.firePerimeterHistory as string,
};

export interface GeoJSONCollection {
  type: 'FeatureCollection';
  features: Array<{ type: 'Feature'; geometry: { type: string; coordinates: unknown } | null; properties: Record<string, unknown> }>;
}

const envelope = (west: number, south: number, east: number, north: number) => ({
  geometry: `${west},${south},${east},${north}`,
  geometryType: 'esriGeometryEnvelope',
  inSR: 4326,
  spatialRel: 'esriSpatialRelIntersects',
});

/** Current perimeters (US), simplified to ~500 m, which is invisible at map zooms but much smaller. */
export function getFirePerimeters() {
  return wfigs.get<GeoJSONCollection>(
    WFIGS.perimeters,
    { where: '1=1', outFields: '*', outSR: 4326, geometryPrecision: 3, maxAllowableOffset: 0.005, f: 'geojson' },
    { ttl: 15 * MINUTE }
  );
}

/** Current incident points within a box around a place. */
export function getIncidentsNear(place: LatLon, radiusKm = 250) {
  const deg = radiusKm / 100;
  const { latitude: lat, longitude: lon } = place;
  return wfigs.get<GeoJSONCollection>(WFIGS.incidents, {
    where: '1=1',
    ...envelope(lon - deg * 1.3, lat - deg, lon + deg * 1.3, lat + deg),
    outFields: '*',
    outSR: 4326,
    resultRecordCount: 500,
    f: 'geojson',
  });
}

/** Past perimeters (mainly 2021 onward plus certified older fires) near a place. */
export function getFireHistory(place: LatLon, degrees = 1.5) {
  const { latitude: lat, longitude: lon } = place;
  return wfigs.get<GeoJSONCollection>(
    WFIGS.history,
    {
      where: '1=1',
      ...envelope(lon - degrees, lat - degrees, lon + degrees, lat + degrees),
      outFields: '*',
      outSR: 4326,
      geometryPrecision: 3,
      maxAllowableOffset: 0.004,
      resultRecordCount: 2000,
      f: 'geojson',
    },
    { ttl: DAY, timeout: 45000 }
  );
}

export interface Hotspot {
  latitude: number;
  longitude: number;
  [key: string]: unknown;
}

/** FIRMS detections in view, or null when no API Worker is configured (the key lives there). */
export async function getHotspots(bounds: Bounds): Promise<{ points: Hotspot[]; note?: string } | null> {
  if (!BACKEND) return null;
  const { south, west, north, east } = bounds;
  return firms.get(`${BACKEND}/fires/hotspots`, {
    south: south.toFixed(2),
    west: west.toFixed(2),
    north: north.toFixed(2),
    east: east.toFixed(2),
  });
}
