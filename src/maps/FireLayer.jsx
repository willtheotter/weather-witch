import { useState } from 'react';
import { CircleMarker, GeoJSON, Tooltip, useMap, useMapEvents } from 'react-leaflet';
import { describeFire, getHotspots } from '../api/fires.js';
import { useAsync } from '../hooks/useAsync.js';

const boundsKey = (b) =>
  [b.getSouth(), b.getWest(), b.getNorth(), b.getEast()].map((n) => n.toFixed(1)).join(',');

export function FirePerimeters({ data }) {
  return (
    <GeoJSON
      data={data}
      attribution='Fire perimeters: <a href="https://data-nifc.opendata.arcgis.com/">NIFC</a>'
      style={{ color: '#ff6a3d', weight: 1.5, fillColor: '#ff6a3d', fillOpacity: 0.25 }}
      onEachFeature={(feature, layer) => {
        const fire = describeFire(feature.properties);
        const acres = fire.acres ? `${Math.round(fire.acres).toLocaleString()} acres` : 'Size unknown';
        const contained = fire.contained !== undefined && fire.contained !== null ? `, ${fire.contained}% contained` : '';
        layer.bindTooltip(`${fire.name}: ${acres}${contained}`);
      }}
    />
  );
}

/** NASA FIRMS satellite heat detections (needs the Worker and a FIRMS key). */
export function Hotspots({ onStatus }) {
  const map = useMap();
  const [bounds, setBounds] = useState(() => map.getBounds());
  useMapEvents({ moveend: () => setBounds(map.getBounds()) });
  const key = boundsKey(bounds);
  const hotspots = useAsync(async () => {
    const result = await getHotspots({
      south: bounds.getSouth(),
      west: bounds.getWest(),
      north: bounds.getNorth(),
      east: bounds.getEast(),
    });
    onStatus?.({ count: result?.points?.length ?? 0 });
    return result;
  }, [key]);

  return (hotspots.data?.points ?? []).slice(0, 3000).map((p) => (
    <CircleMarker
      key={`${p.latitude},${p.longitude},${p.time}`}
      center={[p.latitude, p.longitude]}
      radius={3}
      pathOptions={{ color: '#ffd23f', weight: 1, fillColor: '#ff8c1a', fillOpacity: 0.9 }}
    >
      <Tooltip>
        Heat detected {p.date} {p.time} UTC{p.frp ? `, ${Math.round(p.frp)} MW` : ''}
      </Tooltip>
    </CircleMarker>
  ));
}
