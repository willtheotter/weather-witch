// National Weather Service: active watches, warnings and advisories (US).
// Free for any lawful use, no key. NWS asks for an identifying User-Agent,
// which browsers can't send, so with the API Worker configured the app asks
// /alerts on the Worker (60 s edge cache). Without it, the browser asks
// api.weather.gov directly (CORS allows it).
//
// Alert polygons for the map come from the NWS GIS service (watch_warn_adv),
// which already joins zone-based alerts to their outlines.
import { BACKEND } from '../../config.js';
import { createProvider, MINUTE } from './core/provider';
import type { Bounds, LatLon } from './core/types';

export const NWS_ALERTS = 'https://api.weather.gov/alerts/active';
export const NWS_WWA = 'https://mapservices.weather.noaa.gov/eventdriven/rest/services/WWA/watch_warn_adv/MapServer/1/query';

// Alerts change minute to minute; one minute matches the Worker's cache.
export const nwsAlerts = createProvider('nws-alerts', { ttl: MINUTE, retries: 1 });
export const nwsWwa = createProvider('nws-wwa', { ttl: 2 * MINUTE });

export interface AlertProps {
  id?: string;
  event: string;
  headline?: string | null;
  severity?: string;
  urgency?: string;
  certainty?: string;
  description?: string | null;
  instruction?: string | null;
  areaDesc?: string;
  onset?: string | null;
  effective?: string | null;
  ends?: string | null;
  expires?: string | null;
  senderName?: string;
}

export interface Alert {
  id: string;
  event: string;
  headline: string | null;
  severity: string | null;
  description: string | null;
  instruction: string | null;
  ends: string | null;
}

interface AlertCollection {
  features?: Array<{ id?: string; properties: AlertProps }>;
}

const point = (lat: number, lon: number) => `${lat.toFixed(4)},${lon.toFixed(4)}`;

/** Raw alert properties at a point (US only). */
export async function getAlertPropsAtPoint(lat: number, lon: number): Promise<AlertProps[]> {
  const direct = () =>
    nwsAlerts.get<AlertCollection>(NWS_ALERTS, { point: point(lat, lon) }, { headers: { Accept: 'application/geo+json' } });
  // If the Worker can't answer (not deployed yet, or down), ask NWS directly.
  const data = BACKEND
    ? await nwsAlerts.get<AlertCollection>(`${BACKEND}/alerts`, { point: point(lat, lon) }).catch((err) => {
        if ((err as { name?: string })?.name === 'AbortError') throw err;
        return direct();
      })
    : await direct();
  return (data.features ?? []).map((f) => ({ id: f.id, ...f.properties }));
}

/** Alerts for a place, shaped for the banner and the Now page. */
export async function getAlerts(place: LatLon): Promise<Alert[]> {
  const props = await getAlertPropsAtPoint(place.latitude, place.longitude);
  return props.map((p) => ({
    id: p.id ?? `${p.event}-${p.onset ?? p.effective ?? ''}`,
    event: p.event,
    headline: p.headline ?? null,
    severity: p.severity ?? null,
    description: p.description ?? null,
    instruction: p.instruction ?? null,
    ends: p.ends ?? p.expires ?? null,
  }));
}

/** Every active alert area in view, as GeoJSON polygons. */
export function getAlertsInView(
  { south, west, north, east, width = 800 }: Bounds & { width?: number },
  { signal }: { signal?: AbortSignal } = {}
) {
  // Simplify outlines to roughly one pixel at the current zoom.
  const offset = Math.max((east - west) / width, 0.0005);
  return nwsWwa.get(
    NWS_WWA,
    {
      where: '1=1',
      geometry: `${west},${south},${east},${north}`,
      geometryType: 'esriGeometryEnvelope',
      inSR: 4326,
      spatialRel: 'esriSpatialRelIntersects',
      outFields: '*',
      outSR: 4326,
      maxAllowableOffset: offset.toFixed(4),
      geometryPrecision: 4,
      f: 'geojson',
    },
    { signal }
  );
}
