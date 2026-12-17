// US Drought Monitor: the weekly D0–D4 drought map (released Thursdays).
// Produced by the National Drought Mitigation Center (UNL), USDA and NOAA;
// credit "Map courtesy of NDMC". Public, no key.
//
// With the API Worker: /drought (one cached copy for everyone, falls back
// to IEM's copy if the official feed fails). Without it: the official
// ArcGIS feed directly.
import { BACKEND, SOURCES } from '../../config.js';
import { createProvider, DAY } from './core/provider';

export const usdm = createProvider('usdm', { ttl: DAY, persist: true, timeout: 30000 });

export const DROUGHT_LEVELS = [
  { dm: 0, label: 'Abnormally dry', color: '#f5e663' },
  { dm: 1, label: 'Moderate drought', color: '#f6c66e' },
  { dm: 2, label: 'Severe drought', color: '#ef9a2f' },
  { dm: 3, label: 'Extreme drought', color: '#d6402b' },
  { dm: 4, label: 'Exceptional drought', color: '#7d1b17' },
] as const;

type Ring = number[][];
type Geometry = { type: 'Polygon'; coordinates: Ring[] } | { type: 'MultiPolygon'; coordinates: Ring[][] };
export interface DroughtMap {
  type: 'FeatureCollection';
  source?: 'usdm' | 'iem';
  validStart?: string | null;
  validEnd?: string | null;
  features: Array<{ type: 'Feature'; geometry: Geometry; properties: { DM: number; validStart?: string | null } }>;
}

export function getDroughtMap(): Promise<DroughtMap> {
  if (BACKEND) return usdm.get<DroughtMap>(`${BACKEND}/drought`);
  return usdm.get<DroughtMap>(SOURCES.drought, {
    where: '1=1',
    outFields: 'DM,ValidStart',
    outSR: 4326,
    geometryPrecision: 3,
    maxAllowableOffset: 0.01,
    f: 'geojson',
  });
}

function inRing(x: number, y: number, ring: Ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
const inPolygon = (x: number, y: number, rings: Ring[]) =>
  rings.length > 0 && inRing(x, y, rings[0]) && !rings.slice(1).some((h) => inRing(x, y, h)); // later rings are holes

/** Whether the point (lon x, lat y) is inside a GeoJSON Polygon or MultiPolygon. */
export function pointInGeometry(x: number, y: number, g: Geometry | null | undefined): boolean {
  if (g?.type === 'Polygon') return inPolygon(x, y, g.coordinates);
  if (g?.type === 'MultiPolygon') return g.coordinates.some((p) => inPolygon(x, y, p));
  return false;
}

/** The worst drought level (0–4) at a point, or -1 for none. */
export function droughtLevelAt(map: DroughtMap | null | undefined, lat: number, lon: number): number {
  let worst = -1;
  for (const f of map?.features ?? []) {
    const dm = Number(f.properties?.DM);
    if (dm <= worst) continue;
    if (pointInGeometry(lon, lat, f.geometry)) worst = dm;
  }
  return worst;
}
