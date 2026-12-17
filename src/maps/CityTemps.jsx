import L from 'leaflet';
import { Marker } from 'react-leaflet';
import { CITIES, CITY_MIN_ZOOM, loadCityTemps } from './cities.js';
import { useAsync } from '../hooks/useAsync.js';
import { useMapView } from './useViewData.js';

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
    if (view.zoom < CITY_MIN_ZOOM[tier]) return null;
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
