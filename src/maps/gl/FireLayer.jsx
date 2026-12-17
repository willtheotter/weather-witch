import { useEffect, useMemo } from 'react';
import { describeFire, getHotspots } from '../../api/fires.js';
import HoverTip from './HoverTip.jsx';
import { pointsOf, useLayerClick, useSourceLayers, useViewLoad } from './hooks.js';

export const FIRMS_CREDIT =
  'Fire detections: <a href="https://firms.modaps.eosdis.nasa.gov/" target="_blank" rel="noopener">NASA FIRMS</a> (VIIRS on NOAA-20 and NOAA-21)';
export const WFIGS_CREDIT = 'Fire perimeters: <a href="https://data-nifc.opendata.arcgis.com/" target="_blank" rel="noopener">NIFC WFIGS</a>';

const MAX_POINTS = 6000;

/** Active fire perimeters (WFIGS, US). Clicking one opens its card. */
export function FirePerimeters({ data, onSelect }) {
  const features = useMemo(
    () =>
      (data?.features ?? []).map((f, i) => {
        const fire = describeFire(f.properties);
        return { ...f, id: i, properties: { ...f.properties, name: fire.name, acres: fire.acres ?? null, contained: fire.contained ?? null } };
      }),
    [data]
  );
  useSourceLayers(
    'fire-perimeters',
    data ? { type: 'geojson', data: { type: 'FeatureCollection', features }, attribution: WFIGS_CREDIT } : null,
    [
      { id: 'fire-perimeters-fill', type: 'fill', paint: { 'fill-color': '#ff6a3d', 'fill-opacity': 0.25 } },
      { id: 'fire-perimeters-edge', type: 'line', paint: { 'line-color': '#ff6a3d', 'line-width': 1.5 } },
    ],
    'polygon'
  );
  useLayerClick('fire-perimeters-fill', onSelect && ((f) => onSelect({ kind: 'fire', item: { id: `perimeter-${f.id}`, ...f.properties } })));
  return (
    <HoverTip
      layers={['fire-perimeters-fill']}
      text={(f) => {
        const p = f.properties;
        const acres = p.acres ? `${Math.round(p.acres).toLocaleString()} acres` : 'Size unknown';
        const contained = p.contained !== null && p.contained !== undefined ? `, ${p.contained}% contained` : '';
        return `${p.name}: ${acres}${contained}`;
      }}
    />
  );
}

/** NASA FIRMS heat detections in view (through the Worker, which holds the key). */
export function Hotspots({ view, onStatus }) {
  const { data, loading, error } = useViewLoad(getHotspots, view, { minZoom: 3 });
  const points = useMemo(() => data?.points ?? [], [data]);
  useEffect(() => {
    onStatus?.({ loading, error, count: points.length, note: data?.note });
  }, [onStatus, points.length, loading, error, data?.note]);

  const geojson = useMemo(
    () => pointsOf(points.slice(0, MAX_POINTS), (p) => ({ frp: p.frp ?? 0, when: `${p.date} ${p.time} UTC`, satellite: p.satellite ?? '' })),
    [points]
  );
  useSourceLayers('hotspots', { type: 'geojson', data: geojson, attribution: FIRMS_CREDIT }, [
    {
      id: 'hotspots-glow',
      type: 'circle',
      paint: {
        'circle-radius': ['interpolate', ['linear'], ['zoom'], 3, 3, 10, 9],
        'circle-color': '#ff8c1a',
        'circle-opacity': 0.25,
        'circle-blur': 0.8,
      },
    },
    {
      id: 'hotspots-dot',
      type: 'circle',
      paint: {
        'circle-radius': ['interpolate', ['linear'], ['zoom'], 3, 1.6, 10, 4.5],
        'circle-color': ['interpolate', ['linear'], ['get', 'frp'], 0, '#ffd23f', 20, '#ff8c1a', 100, '#ff3b30'],
        'circle-stroke-color': '#2b0d00',
        'circle-stroke-width': 0.5,
      },
    },
  ], 'marker');
  return (
    <HoverTip
      layers={['hotspots-dot']}
      text={(f) => `Heat detected ${f.properties.when}${f.properties.frp ? `, ${Math.round(f.properties.frp)} MW` : ''}`}
    />
  );
}
