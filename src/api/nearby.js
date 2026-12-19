// Ground elevation in a ring around a place: 8 directions at two distances.
// The region profile and the nearby-places strip both use it, and they make
// the identical request, so the second one comes from the cache.
import { om, OM_URL } from '../data/providers/openMeteo';

const DIRS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
const RADII_KM = [20, 45];

function offset(lat, lon, bearingDeg, km) {
  const R = 6371;
  const b = (bearingDeg * Math.PI) / 180;
  const p1 = (lat * Math.PI) / 180;
  const l1 = (lon * Math.PI) / 180;
  const d = km / R;
  const p2 = Math.asin(Math.sin(p1) * Math.cos(d) + Math.cos(p1) * Math.sin(d) * Math.cos(b));
  const l2 = l1 + Math.atan2(Math.sin(b) * Math.sin(d) * Math.cos(p1), Math.cos(d) - Math.sin(p1) * Math.sin(p2));
  return [(p2 * 180) / Math.PI, (((l2 * 180) / Math.PI + 540) % 360) - 180];
}

export async function sampleRing(place) {
  const lat = Number(place.latitude.toFixed(3));
  const lon = Number(place.longitude.toFixed(3));
  const points = [{ dir: null, km: 0, latitude: lat, longitude: lon }];
  for (const km of RADII_KM) {
    DIRS.forEach((dir, i) => {
      const [la, lo] = offset(lat, lon, i * 45, km);
      points.push({ dir, km, latitude: Number(la.toFixed(3)), longitude: Number(lo.toFixed(3)) });
    });
  }
  const data = await om.forecast.get(
    OM_URL.elevation,
    { latitude: points.map((p) => p.latitude), longitude: points.map((p) => p.longitude) },
    { ttl: 7 * 24 * 60 * 60 * 1000, retries: 0, optional: true }
  );
  const heights = data?.elevation ?? [];
  const all = points.map((p, i) => ({ ...p, elevation: Number.isFinite(heights[i]) ? heights[i] : null }));
  return { center: all[0], ring: all.slice(1) };
}
