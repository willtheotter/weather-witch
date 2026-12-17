import { useEffect, useMemo, useState } from 'react';
import { ImageOverlay } from 'react-leaflet';
import { SAMPLED, smoothColor, stopsFor } from '../api/sampled.js';
import { useMapView } from './useViewData.js';
import { lattice } from './lattice.js';

/**
 * Hourly forecast for fire danger, sea temperature or waves, drawn as one small
 * image that the browser smooths when it stretches it over the map, so values
 * blend into a gradient instead of showing as blocks. Empty cells (land, for the
 * ocean layers) stay transparent.
 */
export default function SampledGridLayer({ kind, frame = 0, palette = 'standard', onStatus }) {
  const view = useMapView();
  const def = SAMPLED[kind];
  const [state, setState] = useState({ grid: null, data: null, loading: true, error: null });

  const grid = useMemo(() => lattice(view), [view]);

  useEffect(() => {
    let live = true;
    setState((s) => ({ ...s, loading: true, error: null }));
    def.load(grid.points).then(
      (data) => live && setState({ grid, data, loading: false, error: null }),
      (error) => live && setState((s) => ({ ...s, loading: false, error }))
    );
    return () => {
      live = false;
    };
  }, [kind, grid.key]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    onStatus?.({ loading: state.loading, error: state.error, times: state.data?.times ?? [] });
  }, [onStatus, state]);

  const stops = useMemo(() => stopsFor(kind, palette), [kind, palette]);
  const times = state.data?.times ?? [];
  const i = Math.min(Math.max(frame, 0), Math.max(times.length - 1, 0));

  const url = useMemo(() => {
    if (!state.grid || !state.data || typeof document === 'undefined') return null;
    const { cols, rows } = state.grid;
    const canvas = document.createElement('canvas');
    canvas.width = cols;
    canvas.height = rows;
    const ctx = canvas.getContext('2d');
    const image = ctx.createImageData(cols, rows);
    let any = false;
    state.data.values.forEach((series, k) => {
      const v = series?.[i];
      if (v === null || v === undefined) return;
      const [r, g, b] = smoothColor(stops, v);
      image.data.set([r, g, b, 165], k * 4);
      any = true;
    });
    if (!any) return null;
    ctx.putImageData(image, 0, 0);
    return canvas.toDataURL();
  }, [state.grid, state.data, i, stops]);

  if (!url) return null;
  const g = state.grid;
  return <ImageOverlay url={url} bounds={[[g.south, g.west], [g.north, g.east]]} className="sampled-grid" interactive={false} />;
}
