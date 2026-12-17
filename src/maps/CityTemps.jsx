import { om, OM_URL } from '../data/providers/openMeteo';
import L from 'leaflet';
import { Marker } from 'react-leaflet';
import { UNIT_SYSTEMS } from '../config.js';
import { useAsync } from '../hooks/useAsync.js';
import { useMapView } from './useViewData.js';

// [name, lat, lon, tier]: tier 1 shows from continent zoom, 2 from zoom 6, 3 from zoom 8.
const CITIES = [
  ['Los Angeles', 34.05, -118.24, 1], ['San Francisco', 37.77, -122.42, 1], ['San Diego', 32.72, -117.16, 1],
  ['Seattle', 47.61, -122.33, 1], ['Portland', 45.52, -122.68, 1], ['Las Vegas', 36.17, -115.14, 1],
  ['Phoenix', 33.45, -112.07, 1], ['Salt Lake City', 40.76, -111.89, 1], ['Denver', 39.74, -104.99, 1],
  ['Albuquerque', 35.08, -106.65, 1], ['Dallas', 32.78, -96.8, 1], ['Houston', 29.76, -95.37, 1],
  ['Minneapolis', 44.98, -93.27, 1], ['Chicago', 41.88, -87.63, 1], ['Kansas City', 39.1, -94.58, 1],
  ['New Orleans', 29.95, -90.07, 1], ['Atlanta', 33.75, -84.39, 1], ['Miami', 25.76, -80.19, 1],
  ['Washington', 38.91, -77.04, 1], ['New York', 40.71, -74.01, 1], ['Boston', 42.36, -71.06, 1],
  ['Detroit', 42.33, -83.05, 1], ['Anchorage', 61.22, -149.9, 1], ['Honolulu', 21.31, -157.86, 1],
  ['Vancouver', 49.28, -123.12, 1], ['Toronto', 43.65, -79.38, 1], ['Monterrey', 25.69, -100.32, 1],
  ['Sacramento', 38.58, -121.49, 2], ['Fresno', 36.74, -119.79, 2], ['Bakersfield', 35.37, -119.02, 2],
  ['Santa Barbara', 34.42, -119.7, 2], ['Palm Springs', 33.83, -116.55, 2], ['Reno', 39.53, -119.81, 2],
  ['Tucson', 32.22, -110.97, 2], ['Flagstaff', 35.2, -111.65, 2], ['El Paso', 31.76, -106.49, 2],
  ['Boise', 43.62, -116.2, 2], ['Spokane', 47.66, -117.43, 2], ['Tijuana', 32.51, -117.04, 2],
  ['Hermosillo', 29.07, -110.96, 2], ['San Antonio', 29.42, -98.49, 2], ['Austin', 30.27, -97.74, 2],
  ['Oklahoma City', 35.47, -97.52, 2], ['St. Louis', 38.63, -90.2, 2], ['Nashville', 36.16, -86.78, 2],
  ['Long Beach', 33.77, -118.19, 3], ['Pasadena', 34.15, -118.14, 3], ['Santa Monica', 34.02, -118.49, 3],
  ['Burbank', 34.18, -118.31, 3], ['Riverside', 33.95, -117.4, 3], ['Anaheim', 33.84, -117.91, 3],
  ['Lancaster', 34.69, -118.15, 3], ['Ventura', 34.27, -119.23, 3], ['Malibu', 34.03, -118.78, 3],
  ['Big Bear Lake', 34.24, -116.91, 3], ['Oxnard', 34.2, -119.18, 3], ['San Bernardino', 34.11, -117.29, 3],
];
const MIN_ZOOM = { 1: 0, 2: 6, 3: 8 };

function loadCityTemps(units) {
  return om.forecast.get(
    OM_URL.forecast,
    {
      latitude: CITIES.map((c) => c[1]),
      longitude: CITIES.map((c) => c[2]),
      hourly: 'temperature_2m',
      forecast_hours: 24,
      timeformat: 'unixtime',
      timezone: 'GMT',
      ...UNIT_SYSTEMS[units].params,
    },
    { ttl: 30 * 60 * 1000 }
  );
}

const iconCache = new Map();
function labelIcon(text) {
  if (!iconCache.has(text)) {
    iconCache.set(text, L.divIcon({ className: 'city-temp', html: `<span>${text}</span>`, iconSize: null, iconAnchor: [0, 0] }));
  }
  return iconCache.get(text);
}

/** "72°"-style labels at cities, matched to the hour the map is showing. */
export default function CityTemps({ units, time }) {
  const view = useMapView();
  const data = useAsync(() => loadCityTemps(units), [units]);
  const rows = Array.isArray(data.data) ? data.data : data.data ? [data.data] : [];
  if (!rows.length) return null;

  return CITIES.map(([name, lat, lon, tier], i) => {
    if (view.zoom < MIN_ZOOM[tier]) return null;
    if (lat < view.south || lat > view.north || lon < view.west || lon > view.east) return null;
    const h = rows[i]?.hourly;
    if (!h?.time?.length) return null;
    const target = time ?? Date.now() / 1000;
    let best = 0;
    for (let k = 1; k < h.time.length; k++) if (Math.abs(h.time[k] - target) < Math.abs(h.time[best] - target)) best = k;
    const t = h.temperature_2m?.[best];
    if (!Number.isFinite(t)) return null;
    return <Marker key={name} position={[lat, lon]} icon={labelIcon(`${Math.round(t)}°`)} interactive={false} keyboard={false} title={name} />;
  });
}
