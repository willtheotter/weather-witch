import { CircleMarker, MapContainer, Polyline, Tooltip } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import BaseTiles from '../../maps/BaseTiles.jsx';
import { FirePerimeters, Hotspots } from '../../maps/FireLayer.jsx';
import { hasBackend } from '../../api/backend.js';
import { destination } from '../../lib/geo.js';
import { compass } from '../../utils/format.js';

/** Arrow showing where the wind will push a fire over the next 12 hours. */
function SpreadArrow({ fire, spread }) {
  if (!spread?.steady) return null;
  const km = 6 + spread.speed * 0.8;
  const tip = destination(fire.latitude, fire.longitude, spread.toward, km);
  const left = destination(tip[0], tip[1], spread.toward + 150, km * 0.3);
  const right = destination(tip[0], tip[1], spread.toward - 150, km * 0.3);
  const style = { color: '#ffd23f', weight: 3, opacity: 0.95 };
  return (
    <>
      <Polyline positions={[[fire.latitude, fire.longitude], tip]} pathOptions={style} />
      <Polyline positions={[left, tip, right]} pathOptions={style}>
        <Tooltip>Wind pushing toward the {compass(spread.toward)}</Tooltip>
      </Polyline>
    </>
  );
}

export default function FireMap({ place, theme, colors, incidents, spreads, perimeters }) {
  return (
    <MapContainer key={`${place.latitude},${place.longitude}`} center={[place.latitude, place.longitude]} zoom={7} className="map map-short">
      <BaseTiles theme={theme} />
      {perimeters && <FirePerimeters data={perimeters} />}
      {hasBackend && <Hotspots />}
      {incidents.map((f) => (
        <CircleMarker
          key={f.id}
          center={[f.latitude, f.longitude]}
          radius={Math.min(22, 5 + Math.sqrt(f.acres ?? 0) / 12)}
          pathOptions={{ color: '#ff6a3d', weight: 2, fillColor: '#ff6a3d', fillOpacity: 0.55 }}
        >
          <Tooltip>
            {f.name}
            {f.acres ? `: ${Math.round(f.acres).toLocaleString()} acres` : ''}
            {f.contained !== null && f.contained !== undefined ? `, ${f.contained}% contained` : ''}
          </Tooltip>
        </CircleMarker>
      ))}
      {incidents.map((f) => (
        <SpreadArrow key={`arrow-${f.id}`} fire={f} spread={spreads[f.id]} />
      ))}
      <CircleMarker
        center={[place.latitude, place.longitude]}
        radius={6}
        pathOptions={{ color: colors.night, weight: 2, fillColor: colors.ember, fillOpacity: 1 }}
      />
    </MapContainer>
  );
}
