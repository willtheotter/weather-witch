// Small MapLibre maps for the Past and Fire pages: a short map around a place,
// dots with hover labels, wildfire spread arrows and a fixed-region replay grid.
import { useMemo } from 'react';
import GLMap from './GLMap.jsx';
import PlaceDot from './PlaceDot.jsx';
import HoverTip from './HoverTip.jsx';
import { pointsOf, useLayerClick, useSourceLayers } from './hooks.js';
import { spreadArrow } from './PointLayers.jsx';
import { colorAt } from '../../lib/colorScales.js';

const EMPTY = { type: 'FeatureCollection', features: [] };
const REANALYSIS_CREDIT = 'Reanalysis: <a href="https://open-meteo.com/" target="_blank" rel="noopener">Open-Meteo</a> (ERA5, Copernicus; CC BY 4.0)';

/** A short map centred on a place, with the place marked. */
export default function MiniMap({ place, center, zoom = 6, theme, units = 'imperial', label, onView, children, minZoom, maxZoom }) {
  const tone = theme === 'light' ? 'light' : 'dark';
  const at = center ?? [place.latitude, place.longitude];
  return (
    <GLMap
      key={`${at[0]},${at[1]}`}
      center={at}
      zoom={zoom}
      basemap="standard"
      tone={tone}
      imperial={units === 'imperial'}
      onView={onView}
      label={label}
      className="glmap-short"
      minZoom={minZoom}
      maxZoom={maxZoom}
    >
      {children}
      <PlaceDot place={place} tone={tone} />
    </GLMap>
  );
}

/**
 * Dots from items with latitude/longitude.
 *   style(item) -> { color, r, stroke, tip }
 */
export function Dots({ id, items, style, credit }) {
  const data = useMemo(() => pointsOf(items, (item) => ({ color: '#c7adf5', r: 6, stroke: 'rgba(0,0,0,0.45)', ...style(item) })), [items, style]);
  useSourceLayers(
    id,
    { type: 'geojson', data, ...(credit ? { attribution: credit } : {}) },
    [
      {
        id: `${id}-dot`,
        type: 'circle',
        paint: { 'circle-radius': ['get', 'r'], 'circle-color': ['get', 'color'], 'circle-opacity': 0.65, 'circle-stroke-color': ['get', 'stroke'], 'circle-stroke-width': 1.5 },
      },
    ],
    'marker'
  );
  return <HoverTip layers={[`${id}-dot`]} text={(f) => f.properties.tip} />;
}

/**
 * Filled areas from a GeoJSON FeatureCollection.
 *   tip(feature) -> hover label
 */
export function Areas({ id, data, color, tip, credit }) {
  const labelled = useMemo(
    () => (data ? { ...data, features: data.features.map((f) => ({ ...f, properties: { ...f.properties, tip: tip(f) } })) } : null),
    [data, tip]
  );
  useSourceLayers(
    id,
    labelled ? { type: 'geojson', data: labelled, ...(credit ? { attribution: credit } : {}) } : null,
    [
      { id: `${id}-fill`, type: 'fill', paint: { 'fill-color': color, 'fill-opacity': 0.3 } },
      { id: `${id}-line`, type: 'line', paint: { 'line-color': color, 'line-width': 1.2 } },
    ],
    'polygon'
  );
  return <HoverTip layers={[`${id}-fill`]} text={(f) => f.properties.tip} />;
}

/**
 * Lines (say, storm tracks).
 *   lines: [{ id, coordinates: [[lat, lon], …], color, width, opacity, tip }]
 */
export function Lines({ id, lines, credit, onClick }) {
  const data = useMemo(
    () => ({
      type: 'FeatureCollection',
      features: lines.map((l) => ({
        type: 'Feature',
        properties: { id: l.id, color: l.color, width: l.width ?? 2, opacity: l.opacity ?? 0.9, tip: l.tip },
        geometry: { type: 'LineString', coordinates: l.coordinates.map(([lat, lon]) => [lon, lat]) },
      })),
    }),
    [lines]
  );
  useSourceLayers(
    id,
    { type: 'geojson', data, ...(credit ? { attribution: credit } : {}) },
    [
      {
        id: `${id}-line`,
        type: 'line',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': ['get', 'color'], 'line-width': ['get', 'width'], 'line-opacity': ['get', 'opacity'] },
      },
    ],
    'marker'
  );
  useLayerClick(`${id}-line`, onClick && ((f) => onClick(f.properties.id)));
  return <HoverTip layers={[`${id}-line`]} text={(f) => f.properties.tip} />;
}

/** Where the wind will push each fire over the next 12 hours. */
export function SpreadArrows({ fires, spreads }) {
  const data = useMemo(() => {
    const features = fires.flatMap((f) => {
      const s = spreads[f.id];
      // wildfire.js reports speed in the reader's units; the arrow just needs a length.
      return spreadArrow(f, s && { ...s, speedMph: s.speedMph ?? s.speed })?.features ?? [];
    });
    return { type: 'FeatureCollection', features };
  }, [fires, spreads]);
  useSourceLayers(
    'arrows',
    { type: 'geojson', data },
    [
      { id: 'arrows-shaft', type: 'line', filter: ['==', ['get', 'part'], 'shaft'], layout: { 'line-cap': 'round' }, paint: { 'line-color': '#ffd23f', 'line-width': 3 } },
      { id: 'arrows-head', type: 'line', filter: ['==', ['get', 'part'], 'head'], layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#ffd23f', 'line-width': 3 } },
    ],
    'marker'
  );
  return <HoverTip layers={['arrows-head']} text={(f) => f.properties.tip} />;
}

/**
 * Pixels for one frame of a getGrid() result: row 0 is the north edge, so
 * grid rows (south first) are flipped. Exported for tests.
 */
export function replayPixels(grid, variable, scale, frame) {
  const values = grid?.values?.[variable]?.[frame];
  if (!values) return null;
  const n = grid.size;
  const out = new Uint8ClampedArray(n * n * 4);
  let any = false;
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      const c = colorAt(scale, values[i * n + j]);
      if (!c) continue;
      const k = ((n - 1 - i) * n + j) * 4;
      out[k] = c[0];
      out[k + 1] = c[1];
      out[k + 2] = c[2];
      out[k + 3] = Math.round(c[3] * 255);
      any = true;
    }
  }
  return any ? out : null;
}

/** A getGrid() result drawn at one frame, stretched and smoothed by the map. */
export function ReplayGrid({ grid, variable, scale, frame }) {
  const url = useMemo(() => {
    const pixels = typeof document !== 'undefined' && replayPixels(grid, variable, scale, frame);
    if (!pixels) return null;
    const canvas = document.createElement('canvas');
    canvas.width = grid.size;
    canvas.height = grid.size;
    canvas.getContext('2d').putImageData(new ImageData(pixels, grid.size, grid.size), 0, 0);
    return canvas.toDataURL();
  }, [grid, variable, scale, frame]);
  // Grid values sit at cell centres: widen the picture by half a cell all round.
  const edges = grid
    ? {
        west: grid.west - grid.dLon / 2,
        east: grid.west + (grid.size - 0.5) * grid.dLon,
        south: grid.south - grid.dLat / 2,
        north: grid.south + (grid.size - 0.5) * grid.dLat,
      }
    : null;
  const source = url
    ? {
        type: 'image',
        url,
        coordinates: [
          [edges.west, edges.north],
          [edges.east, edges.north],
          [edges.east, edges.south],
          [edges.west, edges.south],
        ],
      }
    : null;
  useSourceLayers('replay-credit', { type: 'geojson', data: EMPTY, attribution: REANALYSIS_CREDIT }, [{ id: 'replay-credit', type: 'circle' }], 'marker');
  useSourceLayers('replay', source, [{ id: 'replay', type: 'raster', paint: { 'raster-opacity': 0.8, 'raster-resampling': 'linear', 'raster-fade-duration': 0 } }], 'weather');
  return null;
}
