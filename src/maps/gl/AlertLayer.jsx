import { useEffect, useMemo } from 'react';
import { alertRank, getAlertsInView, readAlert } from '../../api/alerts.js';
import HoverTip from './HoverTip.jsx';
import { useMapImage, useSourceLayers, useViewLoad } from './hooks.js';

// Red is for hazards only, so alerts get a red scale by severity instead of
// NWS's many type colors: warnings solid, watches striped, advisories light
// with a dashed edge. The pattern carries meaning beyond color alone.
export const ALERT_STYLE = {
  3: { label: 'Warning', color: '#ff3b30', note: 'solid' },
  2: { label: 'Watch', color: '#ff6b5e', note: 'striped' },
  1: { label: 'Advisory', color: '#ff9b8f', note: 'light, dashed edge' },
  0: { label: 'Statement', color: '#ffc2ba', note: 'light, dashed edge' },
};
export const ALERT_CREDIT = 'Alerts: <a href="https://www.weather.gov/" target="_blank" rel="noopener">NOAA National Weather Service</a>';

const when = (s) => {
  const t = Date.parse(s);
  return Number.isFinite(t) ? new Date(t).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' }) : null;
};

const drawStripes = (ctx, size) => {
  ctx.strokeStyle = ALERT_STYLE[2].color;
  ctx.globalAlpha = 0.55;
  ctx.lineWidth = size / 5;
  for (let x = -size; x < size * 2; x += size / 2) {
    ctx.beginPath();
    ctx.moveTo(x, size);
    ctx.lineTo(x + size, 0);
    ctx.stroke();
  }
};

const rankIs = (n) => ['==', ['get', 'rank'], n];

/** NWS watches, warnings and advisories in view (US), in red by severity. */
export default function AlertLayer({ view, onStatus }) {
  const { data, loading, error, needsZoom } = useViewLoad(getAlertsInView, view, { minZoom: 3, refresh: 'alerts' });
  useMapImage('alert-stripes', 16, drawStripes);

  const features = useMemo(
    () =>
      (data?.features ?? [])
        .filter((f) => f.geometry)
        .map((f) => {
          const { type, expires } = readAlert(f.properties);
          return { ...f, properties: { type, rank: alertRank(type), until: when(expires) ?? '' } };
        })
        .sort((a, b) => a.properties.rank - b.properties.rank),
    [data]
  );

  useEffect(() => {
    const counts = new Map();
    for (const f of features) counts.set(f.properties.type, (counts.get(f.properties.type) ?? 0) + 1);
    const types = [...counts]
      .map(([type, count]) => ({ type, count, rank: alertRank(type), color: ALERT_STYLE[alertRank(type)].color }))
      .sort((a, b) => b.rank - a.rank || b.count - a.count);
    onStatus?.({ loading, error, needsZoom, types });
  }, [onStatus, features, loading, error, needsZoom]);

  useSourceLayers(
    'alerts',
    { type: 'geojson', data: { type: 'FeatureCollection', features }, attribution: ALERT_CREDIT },
    [
      {
        id: 'alerts-fill',
        type: 'fill',
        filter: ['!=', ['get', 'rank'], 2],
        paint: {
          'fill-color': ['match', ['get', 'rank'], 3, ALERT_STYLE[3].color, 1, ALERT_STYLE[1].color, ALERT_STYLE[0].color],
          'fill-opacity': ['match', ['get', 'rank'], 3, 0.32, 0.14],
        },
      },
      { id: 'alerts-watch', type: 'fill', filter: rankIs(2), paint: { 'fill-pattern': 'alert-stripes' } },
      {
        id: 'alerts-edge',
        type: 'line',
        filter: ['>=', ['get', 'rank'], 2],
        paint: {
          'line-color': ['match', ['get', 'rank'], 3, ALERT_STYLE[3].color, ALERT_STYLE[2].color],
          'line-width': ['match', ['get', 'rank'], 3, 2.2, 1.5],
        },
      },
      {
        id: 'alerts-edge-light',
        type: 'line',
        filter: ['<', ['get', 'rank'], 2],
        paint: { 'line-color': ALERT_STYLE[1].color, 'line-width': 1, 'line-dasharray': [3, 2] },
      },
    ],
    'polygon'
  );

  return (
    <HoverTip
      layers={['alerts-fill', 'alerts-watch']}
      text={(f) => `${f.properties.type}${f.properties.until ? `, until ${f.properties.until}` : ''}. Click for details.`}
    />
  );
}
