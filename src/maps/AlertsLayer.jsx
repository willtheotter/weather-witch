import { useEffect, useMemo } from 'react';
import L from 'leaflet';
import { GeoJSON } from 'react-leaflet';
import { useLeafletContext } from '@react-leaflet/core';
import { stripeId } from './AlertPatterns.jsx';
import { alertColor, alertRank, getAlertsInView, readAlert } from '../api/alerts.js';
import { useViewData } from './useViewData.js';

const when = (s) => {
  const t = Date.parse(s);
  return Number.isFinite(t) ? new Date(t).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' }) : null;
};

/** NWS watches, warnings and advisories in view. Warnings draw on top. */
export default function AlertsLayer({ onStatus }) {
  const { data, loading, error, view } = useViewData(getAlertsInView, { minZoom: 3 });
  // Alerts draw as SVG (not canvas) so they can use stripe patterns and CSS animation.
  const context = useLeafletContext();
  const svg = useMemo(() => L.svg({ pane: context.pane ?? 'overlayPane', padding: 0.5 }), [context.pane]);

  const features = useMemo(() => {
    const list = (data?.features ?? []).filter((f) => f.geometry);
    return list.sort((a, b) => alertRank(readAlert(a.properties).type) - alertRank(readAlert(b.properties).type));
  }, [data]);

  useEffect(() => {
    const counts = new Map();
    for (const f of features) {
      const { type } = readAlert(f.properties);
      counts.set(type, (counts.get(type) ?? 0) + 1);
    }
    const types = [...counts]
      .map(([type, count]) => ({ type, count, color: alertColor(type) }))
      .sort((a, b) => alertRank(b.type) - alertRank(a.type) || b.count - a.count);
    onStatus?.({ loading, error, types });
  }, [onStatus, features, loading, error]);

  // Rebuild only when the set of alerts (or the zoom's outline detail) changes,
  // not on every pan, so the shapes don't flicker.
  const key = useMemo(() => {
    let hash = 0;
    for (const f of features) {
      const id = String(f.id ?? f.properties?.cap_id ?? f.properties?.objectid ?? '');
      for (let i = 0; i < id.length; i++) hash = (hash * 31 + id.charCodeAt(i)) | 0;
    }
    return `${view.zoom}-${features.length}-${hash}`;
  }, [features, view.zoom]);

  if (!features.length) return null;
  return (
    <GeoJSON
      key={key}
      renderer={svg}
      data={{ type: 'FeatureCollection', features }}
      style={(f) => {
        const { type } = readAlert(f.properties);
        const rank = alertRank(type);
        const color = alertColor(type);
        if (rank === 2) return { color, weight: 1.5, fillColor: `url(#${stripeId(color)})`, fillOpacity: 1 }; // watch: stripes
        if (rank === 3) return { color, weight: 2.2, fillColor: color, fillOpacity: 0.3 }; // warning: solid
        return { color, weight: 1, fillColor: color, fillOpacity: 0.16, dashArray: '4 3' }; // advisory: light, dashed edge
      }}
      onEachFeature={(f, layer) => {
        const { type, expires } = readAlert(f.properties);
        if (alertRank(type) === 3) layer.on('add', () => layer.getElement()?.classList.add('alert-warning'));
        const until = when(expires);
        layer.bindTooltip(`${type}${until ? `, until ${until}` : ''}. Click for details.`, { sticky: true });
      }}
    />
  );
}
