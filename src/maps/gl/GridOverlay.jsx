import { useEffect, useMemo, useRef, useState } from 'react';
import { gridColor, gridDef } from '../../api/sampled.js';
import { latticeFor } from '../lattice.js';
import { useSourceLayers } from './hooks.js';
import { useRefreshKey } from '../refresh.js';

export const OPEN_METEO_CREDIT = 'Forecast grid: <a href="https://open-meteo.com/" target="_blank" rel="noopener">Open-Meteo</a> (CC BY 4.0)';
const EMPTY = { type: 'FeatureCollection', features: [] };
const OPEN_METEO_AIR_CREDIT = 'Smoke: <a href="https://open-meteo.com/" target="_blank" rel="noopener">Open-Meteo</a>, CAMS (CC BY 4.0)';

/**
 * The next 24 hours of a forecast grid for the view, on the snapped lattice.
 * Waits for panning to settle; identical lattices reuse the cached request.
 * Returns { grid, data: { times, values }, loading, error }.
 */
export function useGridData(kind, view, enabled = true) {
  const last = useRef(null);
  const grid = useMemo(() => {
    if (!enabled || !view) return (last.current = null);
    return (last.current = latticeFor({ zoom: view.zoom, ...view.bounds }, last.current, 512));
  }, [enabled, view]);
  const [state, setState] = useState({ grid: null, data: null, loading: false, error: null });
  const refreshKey = useRefreshKey();
  const key = grid ? `${kind}:${grid.key}:${refreshKey}` : '';

  useEffect(() => {
    if (!grid) {
      setState({ grid: null, data: null, loading: false, error: null });
      return undefined;
    }
    let live = true;
    const id = setTimeout(() => {
      setState((s) => ({ ...s, loading: true, error: null }));
      gridDef(kind)
        .load(grid.points)
        .then(
          (data) => live && setState({ grid, data, loading: false, error: null }),
          (error) => live && setState((s) => ({ ...s, loading: false, error }))
        );
    }, 350);
    return () => {
      live = false;
      clearTimeout(id);
    };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps

  return state;
}

/** Frames for the time slider: the hour nearest now is "now", later ones are forecast. */
export function gridFrames(times = [], now = Date.now() / 1000) {
  if (!times.length) return [];
  let nearest = 0;
  times.forEach((t, i) => {
    if (Math.abs(t - now) < Math.abs(times[nearest] - now)) nearest = i;
  });
  return times.map((time, i) => ({ time, kind: i < nearest ? 'past' : i === nearest ? 'now' : 'forecast' }));
}

/** One hour of the grid as a small picture; the map smooths it as it stretches it. */
function picture(grid, data, frame, color) {
  const canvas = document.createElement('canvas');
  canvas.width = grid.cols;
  canvas.height = grid.rows;
  const ctx = canvas.getContext('2d');
  const image = ctx.createImageData(grid.cols, grid.rows);
  let any = false;
  data.values.forEach((series, k) => {
    const c = color(series?.[frame] ?? null);
    if (!c) return;
    image.data.set(c, k * 4);
    any = true;
  });
  if (!any) return null;
  ctx.putImageData(image, 0, 0);
  return canvas.toDataURL();
}

/** Draws a grid from useGridData at one hour. */
export default function GridOverlay({ kind, grid, data, frame = 0, palette = 'standard', opacity = 0.75 }) {
  const color = useMemo(() => gridColor(kind, palette), [kind, palette]);
  const hours = data?.times?.length ?? 0;
  const i = Math.min(Math.max(frame, 0), Math.max(hours - 1, 0));
  const url = useMemo(
    () => (grid && data && typeof document !== 'undefined' ? picture(grid, data, i, color) : null),
    [grid, data, i, color]
  );

  const source = url
    ? {
        type: 'image',
        url,
        coordinates: [
          [grid.west, grid.north],
          [grid.east, grid.north],
          [grid.east, grid.south],
          [grid.west, grid.south],
        ],
      }
    : null;
  // Image sources take no attribution: an empty source carries the credit.
  useSourceLayers(
    'grid-credit',
    { type: 'geojson', data: EMPTY, attribution: kind === 'smoke' ? OPEN_METEO_AIR_CREDIT : OPEN_METEO_CREDIT },
    [{ id: 'grid-credit', type: 'circle' }],
    'marker'
  );
  useSourceLayers(
    'grid',
    source,
    [{ id: 'grid', type: 'raster', paint: { 'raster-opacity': opacity, 'raster-resampling': 'linear', 'raster-fade-duration': 0 } }],
    'weather'
  );
  return null;
}
