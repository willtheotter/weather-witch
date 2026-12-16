import { useEffect } from 'react';
import L from 'leaflet';
import { CircleMarker, Marker, Tooltip } from 'react-leaflet';
import { getQuakes, quakeAge, quakeRadius } from '../api/quakes.js';
import { useAsync } from '../hooks/useAsync.js';

const ago = (time) => {
  const minutes = Math.round((Date.now() - time) / 60000);
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  return hours < 48 ? `${hours} hr ago` : `${Math.round(hours / 24)} days ago`;
};

const ripple = L.divIcon({ className: 'quake-ripple', html: '<span></span><span></span>', iconSize: [60, 60], iconAnchor: [30, 30] });

/** USGS earthquakes: size by magnitude, color by age. */
export default function QuakeLayer({ imperial, onStatus, onSelect, selectedId }) {
  const quakes = useAsync(() => getQuakes(), []);

  useEffect(() => {
    const list = quakes.data ?? [];
    const day = list.filter((q) => Date.now() - q.time < 864e5);
    const strongest = day.reduce((a, q) => (!a || q.mag > a.mag ? q : a), null);
    onStatus?.({ loading: quakes.loading, error: quakes.error, count: list.length, strongest, items: list });
  }, [onStatus, quakes.data, quakes.loading, quakes.error]);

  const recent = (quakes.data ?? []).filter((q) => Date.now() - q.time < 3.6e6);
  const ripples = recent.map((q) => (
    <Marker key={`ripple-${q.id}`} position={[q.latitude, q.longitude]} icon={ripple} interactive={false} keyboard={false} />
  ));

  const dots = (quakes.data ?? []).map((q) => {
    const age = quakeAge(q.time);
    const depth = imperial ? `${Math.round(q.depthKm * 0.621)} mi` : `${Math.round(q.depthKm)} km`;
    return (
      <CircleMarker
        key={q.id}
        center={[q.latitude, q.longitude]}
        radius={quakeRadius(q.mag)}
        bubblingMouseEvents={false}
        eventHandlers={{ click: () => onSelect?.({ kind: 'quake', item: q }) }}
        pathOptions={{
          color: q.id === selectedId ? '#ffffff' : 'rgba(0,0,0,0.6)',
          weight: q.id === selectedId ? 3 : 1,
          fillColor: age.color,
          fillOpacity: 0.75,
        }}
      >
        <Tooltip>
          <strong>M{q.mag.toFixed(1)}</strong> {q.place}
          <br />
          {ago(q.time)}, {depth} deep{q.tsunami ? ', tsunami message issued' : ''}. Click for details.
        </Tooltip>
      </CircleMarker>
    );
  });

  return (
    <>
      {dots}
      {ripples}
    </>
  );
}
