import L from 'leaflet';
import { Marker, Tooltip } from 'react-leaflet';
import { getPointsNow } from '../api/openMeteo.js';
import { placeKey } from '../places/useSavedPlaces.js';
import { useAsync } from '../hooks/useAsync.js';
import { describeWeather } from '../utils/weatherCodes.js';
import { iconSvg } from '../components/icons/Icon.jsx';

const escape = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

function pinIcon(name, temp, icon) {
  return L.divIcon({
    className: 'saved-pin',
    html: `<span class="saved-pin-body"><b>${icon ? `${iconSvg(icon, 14)} ` : ''}${Number.isFinite(temp) ? `${Math.round(temp)}°` : '…'}</b><small>${escape(name)}</small></span>`,
    iconSize: null,
    iconAnchor: [0, 0],
  });
}

/** Your saved places as pins with live temperature; tap one to switch to it. */
export default function SavedPlacesLayer({ places, units, current, onPlace }) {
  const others = places.filter((p) => !current || placeKey(p) !== placeKey(current));
  const key = others.map(placeKey).join('|');
  const now = useAsync(() => (others.length ? getPointsNow(others, units) : Promise.resolve([])), [key, units]);

  return others.map((p, i) => {
    const c = now.data?.[i]?.current;
    const sky = c ? describeWeather(c.weather_code, c.is_day === 1) : null;
    return (
      <Marker
        key={placeKey(p)}
        position={[p.latitude, p.longitude]}
        icon={pinIcon(p.name, c?.temperature_2m, sky?.icon)}
        keyboard={false}
        eventHandlers={{ click: () => onPlace?.(p) }}
      >
        <Tooltip direction="top" offset={[0, -18]}>
          {p.name}
          {sky ? `: ${sky.label.toLowerCase()}` : ''}. Tap to switch here.
        </Tooltip>
      </Marker>
    );
  });
}
