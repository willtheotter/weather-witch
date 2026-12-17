// The marked point (a click on open map) and a halo around the marker whose
// card is open.
import { useSourceLayers } from './hooks.js';

const point = (lat, lon) => ({ type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: [lon, lat] } });

export function ProbeMark({ probe }) {
  useSourceLayers(
    'probe',
    probe ? { type: 'geojson', data: point(probe.lat, probe.lon) } : null,
    [
      { id: 'probe-ring', type: 'circle', paint: { 'circle-radius': 9, 'circle-color': 'rgba(0,0,0,0)', 'circle-stroke-color': '#ffffff', 'circle-stroke-width': 2.5 } },
      { id: 'probe-dot', type: 'circle', paint: { 'circle-radius': 3, 'circle-color': '#ffffff' } },
    ],
    'marker'
  );
  return null;
}

export function SelectionHalo({ item }) {
  const ok = item && Number.isFinite(item.latitude) && Number.isFinite(item.longitude);
  useSourceLayers(
    'halo',
    ok ? { type: 'geojson', data: point(item.latitude, item.longitude) } : null,
    [{ id: 'halo', type: 'circle', paint: { 'circle-radius': 20, 'circle-color': 'rgba(199, 173, 245, 0.18)', 'circle-stroke-color': '#c7adf5', 'circle-stroke-width': 2 } }],
    'polygon'
  );
  return null;
}
