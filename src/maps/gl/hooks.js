// Small hooks that add and remove MapLibre sources and layers from React.
// Each re-adds its pieces whenever the style reloads (styleKey changes).
import { useEffect, useRef } from 'react';
import { clickableLayers, useGLMap } from './GLMap.jsx';
import { MARKER_ANCHOR, WEATHER_ANCHOR } from './witchStyle.js';

const BEFORE = { weather: WEATHER_ANCHOR, marker: MARKER_ANCHOR };

function removeAll(map, sourceId, layerIds) {
  if (!map.style) return; // map already removed
  for (const id of layerIds) if (map.getLayer(id)) map.removeLayer(id);
  if (map.getSource(sourceId)) map.removeSource(sourceId);
}

/**
 * Adds one source and its layers while `source` is non-null.
 *   id:      source id (layer ids should start with it)
 *   source:  a MapLibre source spec, or null to show nothing
 *   layers:  layer specs (without `source`)
 *   below:   'weather' (overlays) or 'marker' (points, outlines)
 * GeoJSON data and raster tile URLs update in place, without re-adding.
 */
export function useSourceLayers(id, source, layers, below = 'weather') {
  const { map, styleKey } = useGLMap();
  const layerIds = layers.map((l) => l.id);
  const key = layerIds.join('|');
  const shape = source ? `${source.type}:${source.type === 'geojson' ? '' : JSON.stringify(source)}` : '';
  const added = useRef(false);

  // Add (or re-add after a style swap) when the source kind or layer set changes.
  useEffect(() => {
    if (!map || !source) return undefined;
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
    if (!map || !data || !added.current) return;
    map.getSource(id)?.setData(data);
  }, [map, id, data]);

  // Paint and layout changes: apply in place.
  const style = JSON.stringify(layers.map((l) => [l.paint, l.layout, l.filter, l.minzoom, l.maxzoom]));
  useEffect(() => {
    if (!map || !added.current) return;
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
export function useLayerClick(layerId, onClick, { cursor = true } = {}) {
  const { map, styleKey } = useGLMap();
  const handler = useRef(onClick);
  handler.current = onClick;
  useEffect(() => {
    if (!map || !onClick) return undefined;
    const click = (e) => {
      const f = e.features?.[0];
      if (!f) return;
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
