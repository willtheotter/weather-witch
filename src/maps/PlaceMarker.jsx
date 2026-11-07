import L from 'leaflet';
import { Marker, Tooltip } from 'react-leaflet';

// A dot with a slow pulsing ring, so "your place" stands out from the city
// labels printed on the base map.
const icon = L.divIcon({
  className: 'place-pin',
  html: '<span class="place-pin-pulse"></span><span class="place-pin-dot"></span>',
  iconSize: [24, 24],
  iconAnchor: [12, 12],
});

export default function PlaceMarker({ place }) {
  return (
    <Marker position={[place.latitude, place.longitude]} icon={icon} keyboard={false} zIndexOffset={1000}>
      <Tooltip direction="top" offset={[0, -12]}>
        {place.name}
      </Tooltip>
    </Marker>
  );
}
