import { useEffect } from 'react';
import { CircleMarker, Tooltip, useMap } from 'react-leaflet';
import { getSnowpack, snowLevel } from '../api/water.js';
import { useAsync } from '../hooks/useAsync.js';
import { useMapView } from './useViewData.js';
import { useClusters } from './useClusters.js';

const CLUSTER_UNTIL_ZOOM = 7;

function SiteMarker({ s, imperial, onSelect, selected }) {
  const level = snowLevel(s.percentOfMedian);
  const swe = imperial ? `${s.sweIn.toFixed(1)} in` : `${Math.round(s.sweIn * 25.4)} mm`;
  const elevation = s.elevationFt
    ? imperial
      ? `${Math.round(s.elevationFt).toLocaleString()} ft`
      : `${Math.round(s.elevationFt * 0.3048).toLocaleString()} m`
    : null;
  return (
    <CircleMarker
      center={[s.latitude, s.longitude]}
      radius={selected ? 9 : 4 + Math.min(6, Math.sqrt(s.sweIn) * 2)}
      bubblingMouseEvents={false}
      eventHandlers={{ click: () => onSelect?.({ kind: 'snow', item: s }) }}
      pathOptions={{
        color: selected ? '#ffffff' : 'rgba(0,0,0,0.55)',
        weight: selected ? 3 : 1,
        fillColor: level.color,
        fillOpacity: s.percentOfMedian === null ? 0.45 : 0.95,
      }}
    >
      <Tooltip>
        <strong>{s.name}</strong>
        {elevation && ` (${elevation})`}
        <br />
        {swe} of water in the snow
        {s.percentOfMedian !== null && `, ${Math.round(s.percentOfMedian)}% of normal for the date`}. Click for the season.
      </Tooltip>
    </CircleMarker>
  );
}

/** Several nearby sites as one bubble: size grows with the count, color shows the average. */
function ClusterMarker({ cluster }) {
  const map = useMap();
  const withPct = cluster.items.filter((s) => s.percentOfMedian !== null);
  const avg = withPct.length ? withPct.reduce((a, s) => a + s.percentOfMedian, 0) / withPct.length : null;
  const level = snowLevel(avg);
  const radius = Math.min(22, 8 + Math.sqrt(cluster.items.length) * 2.5);
  return (
    <CircleMarker
      center={[cluster.latitude, cluster.longitude]}
      radius={radius}
      bubblingMouseEvents={false}
      eventHandlers={{ click: () => map.flyTo([cluster.latitude, cluster.longitude], Math.min(map.getZoom() + 2, CLUSTER_UNTIL_ZOOM)) }}
      pathOptions={{ color: '#ffffff', weight: 2, fillColor: level.color, fillOpacity: avg === null ? 0.55 : 0.9 }}
    >
      <Tooltip permanent direction="center" className="cluster-count">
        {cluster.items.length}
      </Tooltip>
    </CircleMarker>
  );
}

/** SNOTEL sites colored by snowpack against the usual amount for the date. */
export default function SnowLayer({ imperial, onStatus, onSelect, selectedId }) {
  const snow = useAsync(() => getSnowpack(), []);
  const stations = snow.data?.stations ?? [];
  const { zoom } = useMapView();
  const clusters = useClusters(stations, zoom, { maxZoom: CLUSTER_UNTIL_ZOOM });

  useEffect(() => {
    onStatus?.({ loading: snow.loading, error: snow.error, count: snow.data?.stations?.length, items: snow.data?.stations });
  }, [onStatus, snow.data, snow.loading, snow.error]);

  return clusters.map((c) =>
    c.items.length === 1 ? (
      <SiteMarker key={c.items[0].id} s={c.items[0]} imperial={imperial} onSelect={onSelect} selected={c.items[0].id === selectedId} />
    ) : (
      <ClusterMarker key={`c-${c.items[0].id}-${c.items.length}`} cluster={c} />
    )
  );
}
