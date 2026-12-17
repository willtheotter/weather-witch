// Everything the point inspector shows for one clicked spot.
import { om, OM_URL } from '../data/providers/openMeteo';
import { UNIT_SYSTEMS } from '../config.js';
import { getDroughtMap } from './drought.js';
import { getActiveIncidents } from './wildfire.js';
import { getReservoirs, getRiverGauges, getSnowpack } from './water.js';
import { getQuakes } from './quakes.js';
import { BACKEND } from '../config.js';
import { SAMPLED } from './sampled.js';
import { metersToUserSnow } from '../lib/units.js';
import { haversineKm } from '../lib/geo.js';

export function getPointConditions(lat, lon, units) {
  return om.forecast.get(
    OM_URL.forecast,
    {
      latitude: lat.toFixed(3),
      longitude: lon.toFixed(3),
      timezone: 'auto',
      current: [
        'temperature_2m',
        'apparent_temperature',
        'relative_humidity_2m',
        'wind_speed_10m',
        'wind_direction_10m',
        'wind_gusts_10m',
        'precipitation',
      ],
      hourly: ['temperature_2m', 'precipitation_probability'],
      daily: ['temperature_2m_max', 'temperature_2m_min', 'precipitation_probability_max', 'uv_index_max', 'sunrise', 'sunset'],
      forecast_hours: 24,
      ...UNIT_SYSTEMS[units].params,
    },
    { ttl: 10 * 60 * 1000 }
  );
}

const inUS = (lat, lon) => lat > 17 && lat < 72 && lon > -180 && lon < -64;

function inRing(x, y, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

function inPolygon(x, y, rings) {
  if (!rings?.length || !inRing(x, y, rings[0])) return false;
  for (let k = 1; k < rings.length; k++) if (inRing(x, y, rings[k])) return false; // holes
  return true;
}

export function pointInGeometry(x, y, g) {
  if (g?.type === 'Polygon') return inPolygon(x, y, g.coordinates);
  if (g?.type === 'MultiPolygon') return g.coordinates.some((p) => inPolygon(x, y, p));
  return false;
}

/** Worst US Drought Monitor class (0–4) at the point, -1 for none, null outside the US. */
export async function droughtAt(lat, lon) {
  if (!inUS(lat, lon)) return null;
  const map = await getDroughtMap();
  let worst = -1;
  for (const f of map?.features ?? []) {
    const dm = Number(f.properties?.DM);
    if (dm > worst && pointInGeometry(lon, lat, f.geometry)) worst = dm;
  }
  return worst;
}

export async function nearestFire(lat, lon) {
  if (!inUS(lat, lon)) return null;
  const fires = await getActiveIncidents({ latitude: lat, longitude: lon }, 250);
  return fires[0] ?? null;
}

export async function nearestGauge(lat, lon) {
  if (!BACKEND || !inUS(lat, lon)) return null;
  const data = await getRiverGauges({ south: lat - 0.3, north: lat + 0.3, west: lon - 0.4, east: lon + 0.4 });
  let best = null;
  for (const g of data?.gauges ?? []) {
    const km = haversineKm(lat, lon, g.latitude, g.longitude);
    if (!best || km < best.distanceKm) best = { ...g, distanceKm: km };
  }
  return best;
}

const levelOf = (stops, v) => [...stops].reverse().find((s) => v >= s.min);

/**
 * The active map layer's own value at a point, for the top of the inspector.
 * Returns { label, value } or null when the layer has nothing point-specific.
 */
export async function getLayerValue(layer, lat, lon, { units, imperial, oceanVar }) {
  const point = [{ lat, lon }];
  if (layer === 'fireDanger') {
    const { values } = await SAMPLED.fireDanger.load(point);
    const v = values[0]?.[0];
    if (v === null || v === undefined) return null;
    return { label: 'Fire danger', value: `index ${Math.round(v)} (${levelOf(SAMPLED.fireDanger.stops, v).label.toLowerCase()})` };
  }
  if (layer === 'ocean') {
    const { values } = await SAMPLED[oceanVar].load(point);
    const v = values[0]?.[0];
    if (v === null || v === undefined) return { label: 'Ocean', value: 'No ocean data here (on land or too close to shore)' };
    return { label: oceanVar === 'sst' ? 'Sea surface' : 'Waves', value: SAMPLED[oceanVar].describe(v, imperial).replace(/^(Sea surface|Waves) /, '') };
  }
  if (layer === 'smoke') {
    const data = await om.air.get(
      OM_URL.air,
      { latitude: lat.toFixed(3), longitude: lon.toFixed(3), current: ['pm2_5', 'us_aqi'], timezone: 'auto' },
      { ttl: 15 * 60 * 1000 }
    );
    const c = data?.current;
    if (!Number.isFinite(c?.pm2_5)) return null;
    return { label: 'Smoke (PM2.5)', value: `${Math.round(c.pm2_5)} µg/m³${Number.isFinite(c.us_aqi) ? `, AQI ${Math.round(c.us_aqi)}` : ''} (modeled)` };
  }
  if (layer === 'snow') {
    const data = await om.forecast.get(
      OM_URL.forecast,
      { latitude: lat.toFixed(3), longitude: lon.toFixed(3), current: ['snow_depth'], timezone: 'auto' },
      { ttl: 30 * 60 * 1000 }
    );
    const depth = data?.current?.snow_depth;
    if (!Number.isFinite(depth)) return null;
    return { label: 'Snow depth', value: depth > 0 ? `${metersToUserSnow(depth, units).toFixed(1)} ${UNIT_SYSTEMS[units].snow} (modeled)` : 'None' };
  }
  return null;
}

// ---------- more nearby things for the inspector ----------

function nearest(list, lat, lon, maxKm) {
  let best = null;
  for (const item of list ?? []) {
    const km = haversineKm(lat, lon, item.latitude, item.longitude);
    if (km <= maxKm && (!best || km < best.distanceKm)) best = { ...item, distanceKm: km };
  }
  return best;
}

export async function nearestReservoir(lat, lon) {
  if (!BACKEND || !inUS(lat, lon)) return null;
  const data = await getReservoirs();
  return nearest(data?.reservoirs, lat, lon, 250);
}

/** Nearest snow site with snow data, within 80 km. */
export async function nearestSnowSite(lat, lon) {
  if (!BACKEND || !inUS(lat, lon)) return null;
  const data = await getSnowpack();
  return nearest(data?.stations, lat, lon, 80);
}

/** The strongest quake within 300 km in the past week, and how many there were. */
export async function quakesNear(lat, lon) {
  const all = await getQuakes();
  const close = all
    .map((q) => ({ ...q, distanceKm: haversineKm(lat, lon, q.latitude, q.longitude) }))
    .filter((q) => q.distanceKm <= 300);
  if (!close.length) return { count: 0, strongest: null };
  return { count: close.length, strongest: close.reduce((a, q) => (q.mag > a.mag ? q : a)) };
}

/** Modeled air quality right now (works everywhere, unlike ground monitors). */
export async function modeledAir(lat, lon) {
  const data = await om.air.get(
    OM_URL.air,
    { latitude: lat.toFixed(3), longitude: lon.toFixed(3), current: ['us_aqi', 'pm2_5'], timezone: 'auto' },
    { ttl: 15 * 60 * 1000 }
  );
  const aqi = data?.current?.us_aqi;
  return Number.isFinite(aqi) ? { aqi, pm25: data.current.pm2_5 } : null;
}
