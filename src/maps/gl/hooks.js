// Small hooks that add and remove MapLibre sources and layers from React.
// Each re-adds its pieces whenever the style reloads (styleKey changes).
import { useEffect, useRef, useState } from 'react';
import { clickableLayers, styleReady, useGLMap } from './GLMap.jsx';
import { MARKER_ANCHOR, POLYGON_ANCHOR, WEATHER_ANCHOR } from './witchStyle.js';
import { useRefreshKey } from '../refresh.js';

const BEFORE = { weather: WEATHER_ANCHOR, polygon: POLYGON_ANCHOR, marker: MARKER_ANCHOR };

function removeAll(map, sourceId, layerIds) {
  if (!styleReady(map)) return; // map removed, or mid style swap (which drops them anyway)
  for (const id of layerIds) if (map.getLayer(id)) map.removeLayer(id);
  if (map.getSource(sourceId)) map.removeSource(sourceId);
}

/**
 * Adds one source and its layers while `source` is non-null.
 *   id:      source id (layer ids should start with it)
 *   source:  a MapLibre source spec, or null to show nothing
 *   layers:  layer specs (without `source`)
 *   below:   'weather' (rasters), 'polygon' (areas) or 'marker' (points)
 * GeoJSON data and raster tile URLs update in place, without re-adding.
 */
export function useSourceLayers(id, source, layers, below = 'weather') {
  const { map, styleKey } = useGLMap();
  const layerIds = layers.map((l) => l.id);
  const key = layerIds.join('|');
  // What forces a re-add: anything but GeoJSON data and an image's picture and corners.
  const inPlace = source?.type === 'geojson' || source?.type === 'image';
  const shape = source ? `${source.type}:${inPlace ? '' : JSON.stringify(source)}` : '';
  const added = useRef(false);

  // Add (or re-add after a style swap) when the source kind or layer set changes.
  useEffect(() => {
    if (!map || !source || !styleReady(map)) return undefined; // re-runs when the style loads
    removeAll(map, id, layerIds);
    map.addSource(id, source);
    for (const layer of layers) map.addLayer({ ...layer, source: id }, map.getLayer(BEFORE[below]) ? BEFORE[below] : undefined);
    added.current = true;
    return () => {
      added.current = false;
      removeAll(map, id, layerIds);
    };
  }, [map, styleKey, id, key, shape, below]); // eslint-disable-line react-hooks/exhaustive-deps

  // New GeoJSON data: update in place.
  const data = source?.type === 'geojson' ? source.data : null;
  useEffect(() => {
    if (!map || !data || !added.current || !styleReady(map)) return;
    map.getSource(id)?.setData(data);
  }, [map, id, data]);

  // A new picture for an image source: swap it in place.
  const image = source?.type === 'image' ? `${source.url}|${JSON.stringify(source.coordinates)}` : null;
  useEffect(() => {
    if (!map || !image || !added.current || !styleReady(map)) return;
    map.getSource(id)?.updateImage({ url: source.url, coordinates: source.coordinates });
  }, [map, id, image]); // eslint-disable-line react-hooks/exhaustive-deps

  // Paint and layout changes: apply in place.
  const style = JSON.stringify(layers.map((l) => [l.paint, l.layout, l.filter, l.minzoom, l.maxzoom]));
  useEffect(() => {
    if (!map || !added.current || !styleReady(map)) return;
    for (const l of layers) {
      if (!map.getLayer(l.id)) continue;
      for (const [k, v] of Object.entries(l.paint ?? {})) map.setPaintProperty(l.id, k, v);
      for (const [k, v] of Object.entries(l.layout ?? {})) map.setLayoutProperty(l.id, k, v);
      if (l.filter) map.setFilter(l.id, l.filter);
    }
  }, [map, style]); // eslint-disable-line react-hooks/exhaustive-deps
}

/**
 * Clicks and hovers on a layer. The layer is registered as clickable so the
 * map doesn't also treat the click as one on open ground.
 *   onClick(feature, event), cursor: show a pointer on hover
 */
// Points before lines before areas: a storm report on a front, or a front
// across an outlook area, opens the one the reader most likely aimed at.
const SHAPE_RANK = { Point: 0, MultiPoint: 0, LineString: 1, MultiLineString: 1, Polygon: 2, MultiPolygon: 2 };

/** Which clickable layer gets a click at this point: the most specific shape, then the topmost. */
export function clickOwner(map, point) {
  const layers = [...clickableLayers(map)].filter((id) => map.getLayer(id));
  if (!layers.length) return null;
  const hits = map.queryRenderedFeatures(point, { layers });
  let best = null;
  for (const f of hits) {
    const rank = SHAPE_RANK[f.geometry?.type] ?? 3;
    if (!best || rank < best.rank) best = { rank, id: f.layer.id };
  }
  return best?.id ?? null;
}

export function useLayerClick(layerId, onClick, { cursor = true } = {}) {
  const { map, styleKey } = useGLMap();
  const handler = useRef(onClick);
  handler.current = onClick;
  useEffect(() => {
    if (!map || !onClick) return undefined;
    const click = (e) => {
      const f = e.features?.[0];
      if (!f || clickOwner(map, e.point) !== layerId) return;
      handler.current?.(f, e);
    };
    const enter = () => cursor && (map.getCanvas().style.cursor = 'pointer');
    const leave = () => cursor && (map.getCanvas().style.cursor = '');
    clickableLayers(map).add(layerId);
    map.on('click', layerId, click);
    map.on('mouseenter', layerId, enter);
    map.on('mouseleave', layerId, leave);
    return () => {
      clickableLayers(map).delete(layerId);
      map.off('click', layerId, click);
      map.off('mouseenter', layerId, enter);
      map.off('mouseleave', layerId, leave);
    };
  }, [map, styleKey, layerId, Boolean(onClick), cursor]); // eslint-disable-line react-hooks/exhaustive-deps
}

/** GeoJSON FeatureCollection from items with latitude/longitude. */
export const pointsOf = (items, props = (item) => item) => ({
  type: 'FeatureCollection',
  features: (items ?? [])
    .filter((item) => Number.isFinite(item.latitude) && Number.isFinite(item.longitude))
    .map((item) => ({ type: 'Feature', geometry: { type: 'Point', coordinates: [item.longitude, item.latitude] }, properties: props(item) })),
});

/**
 * Loads data for the map's view a moment after panning stops, cancelling the
 * request for the view before. Skips loading below minZoom, and loads again
 * when the map is refreshed (`refresh`: which kind counts, see refresh.js).
 *   load({ south, west, north, east, zoom }, { signal })
 * Returns { data, loading, error, needsZoom }.
 */
export function useViewLoad(load, view, { minZoom = 0, enabled = true, key = '', delay = 350, refresh = 'all' } = {}) {
  const refreshKey = useRefreshKey(refresh);
  const want = Boolean(enabled && view && view.zoom >= minZoom);
  const [settled, setSettled] = useState(view);
  const [state, setState] = useState({ data: null, loading: false, error: null });

  useEffect(() => {
    const id = setTimeout(() => setSettled(view), delay);
    return () => clearTimeout(id);
  }, [view, delay]);

  useEffect(() => {
    if (!want || !settled) {
      setState({ data: null, loading: false, error: null });
      return undefined;
    }
    let live = true;
    const controller = new AbortController();
    setState((s) => ({ ...s, loading: true, error: null }));
    Promise.resolve(load({ ...settled.bounds, zoom: settled.zoom }, { signal: controller.signal })).then(
      (data) => live && setState({ data, loading: false, error: null }),
      (error) => live && error?.name !== 'AbortError' && setState({ data: null, loading: false, error })
    );
    return () => {
      live = false;
      controller.abort();
    };
  }, [want, want ? settled : null, key, refreshKey]); // eslint-disable-line react-hooks/exhaustive-deps

  return { ...state, needsZoom: Boolean(enabled && view && view.zoom < minZoom) };
}

/**
 * Adds an image (from a canvas-drawing function) for fill-pattern, line-pattern
 * or icons, drawn at twice its display size. `size` is a number (square) or
 * [width, height]; draw(ctx, width, height).
 */
export function useMapImage(name, size, draw) {
  const { map, styleKey } = useGLMap();
  const [w, h] = Array.isArray(size) ? size : [size, size];
  useEffect(() => {
    if (!map || map.hasImage(name)) return;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    draw(canvas.getContext('2d'), w, h);
    map.addImage(name, canvas.getContext('2d').getImageData(0, 0, w, h), { pixelRatio: 2 });
  }, [map, styleKey, name]); // eslint-disable-line react-hooks/exhaustive-deps
}
