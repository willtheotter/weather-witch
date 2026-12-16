import { useEffect, useMemo } from 'react';
import L from 'leaflet';
import { CircleMarker, Marker, Polyline, Tooltip } from 'react-leaflet';
import { useLeafletContext } from '@react-leaflet/core';
import { getActiveIncidents } from '../api/wildfire.js';
import { getFireOutlook } from '../api/fireOutlook.js';
import { useAsync } from '../hooks/useAsync.js';
import { destination, haversineKm } from '../lib/geo.js';
import { compass } from '../utils/format.js';
import { useViewData } from './useViewData.js';

export const FIRE_MIN_ZOOM = 4;

// A soft, slowly breathing glow behind large fires that aren't contained yet.
const glowCache = new Map();
function glowIcon(acres) {
  const size = Math.round(Math.min(90, 30 + Math.sqrt(acres) / 4));
  if (!glowCache.has(size)) {
    glowCache.set(size, L.divIcon({ className: 'fire-glow', html: '<span></span>', iconSize: [size, size], iconAnchor: [size / 2, size / 2] }));
  }
  return glowCache.get(size);
}

function loadInView(view) {
  const lat = (view.north + view.south) / 2;
  const lon = (view.east + view.west) / 2;
  const radiusKm = Math.min(800, haversineKm(lat, lon, view.north, view.east));
  return getActiveIncidents({ latitude: lat, longitude: lon }, radiusKm);
}

/** Arrow showing where the wind will push the selected fire over the next 12 hours. */
function SpreadArrow({ fire, spread }) {
  // SVG so the dashes can move with CSS, which makes the arrow read as motion.
  const context = useLeafletContext();
  const svg = useMemo(() => L.svg({ pane: context.pane ?? 'overlayPane' }), [context.pane]);
  if (!spread?.steady) return null;
  const km = 6 + spread.speedMph * 0.8;
  const tip = destination(fire.latitude, fire.longitude, spread.toward, km);
  const left = destination(tip[0], tip[1], spread.toward + 150, km * 0.3);
  const right = destination(tip[0], tip[1], spread.toward - 150, km * 0.3);
  const style = { color: '#ffd23f', weight: 3, opacity: 0.95 };
  return (
    <>
      <Polyline
        positions={[[fire.latitude, fire.longitude], tip]}
        renderer={svg}
        className="spread-arrow-shaft"
        pathOptions={{ ...style, dashArray: '10 8' }}
        interactive={false}
      />
      <Polyline positions={[left, tip, right]} renderer={svg} pathOptions={style}>
        <Tooltip>Wind pushing toward the {compass(spread.toward)} over the next 12 hours</Tooltip>
      </Polyline>
    </>
  );
}

/** Reported wildfires (point incidents), sized by acres. Click for details. */
export default function FireIncidentsLayer({ units, onSelect, selectedId, onStatus }) {
  const { data, loading, error, needsZoom } = useViewData(loadInView, { minZoom: FIRE_MIN_ZOOM });
  const fires = data ?? [];
  const selected = fires.find((f) => f.id === selectedId) ?? null;
  const outlook = useAsync(() => (selected ? getFireOutlook(selected, units) : Promise.resolve(null)), [selected?.id, units]);

  useEffect(() => {
    onStatus?.({ loading, error, needsZoom, count: data?.length, items: data });
  }, [onStatus, data, loading, error, needsZoom]);

  return (
    <>
      {fires
        .filter((f) => (f.acres ?? 0) >= 1000 && !(f.contained >= 100))
        .map((f) => (
          <Marker key={`glow-${f.id}`} position={[f.latitude, f.longitude]} icon={glowIcon(f.acres)} interactive={false} keyboard={false} />
        ))}
      {fires.map((f) => {
        const isSelected = f.id === selectedId;
        return (
          <CircleMarker
            key={f.id}
            center={[f.latitude, f.longitude]}
            radius={Math.min(22, 5 + Math.sqrt(f.acres ?? 0) / 12)}
            bubblingMouseEvents={false}
            eventHandlers={{ click: () => onSelect?.({ kind: 'fire', item: f }) }}
            pathOptions={{
              color: isSelected ? '#ffffff' : '#ff6a3d',
              weight: isSelected ? 3 : 2,
              fillColor: '#ff6a3d',
              fillOpacity: 0.55,
            }}
          >
            <Tooltip>
              <strong>{f.name}</strong>
              {f.acres ? `: ${Math.round(f.acres).toLocaleString()} acres` : ''}
              {f.contained !== null && f.contained !== undefined ? `, ${f.contained}% contained` : ''}
              <br />
              Click for details and wind.
            </Tooltip>
          </CircleMarker>
        );
      })}
      {selected && <SpreadArrow fire={selected} spread={outlook.data?.spread} />}
    </>
  );
}
