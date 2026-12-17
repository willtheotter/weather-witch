import { createContext, useContext, useEffect, useRef, useState } from 'react';
import * as maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import { witchStyle } from './witchStyle.js';

// MapLibre looks for its worker beside its own file, which bundling renames;
// point it at the copy Vite ships.
maplibregl.setWorkerUrl(workerUrl);

/** { map, styleKey }: styleKey changes each time a style finishes loading, so layers re-add themselves. */
const MapContext = createContext({ map: null, styleKey: 0 });
export const useGLMap = () => useContext(MapContext);

/** Layer ids whose features handle their own clicks (see useLayerClick). */
const CLICKABLE = new WeakMap();
export function clickableLayers(map) {
  if (!CLICKABLE.has(map)) CLICKABLE.set(map, new Set());
  return CLICKABLE.get(map);
}

export const prefersReducedMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Plain bounds from the map, with longitudes wrapped into -180..180. */
export function viewOf(map) {
  const c = map.getCenter().wrap();
  const b = map.getBounds();
  const wrap = (lon) => ((((lon + 180) % 360) + 360) % 360) - 180;
  const width = b.getEast() - b.getWest();
  return {
    lat: c.lat,
    lon: c.lng,
    zoom: map.getZoom(),
    bounds: {
      south: Math.max(-85, b.getSouth()),
      north: Math.min(85, b.getNorth()),
      west: width >= 360 ? -180 : wrap(b.getWest()),
      east: width >= 360 ? 180 : wrap(b.getEast()),
    },
  };
}

/**
 * A MapLibre map with the Weather Witch style.
 *   center [lat, lon], zoom: the first view
 *   basemap, tone, relief:   the style (changing these swaps the style; layers re-add)
 *   onView(view):            after each pan or zoom (see viewOf)
 *   onClick({lat, lon}):     a click on open map (not on a clickable layer)
 *   onMap(map):              the MapLibre instance, once
 *   label:                   accessible name for the map region
 */
export default function GLMap({ center, zoom = 6, basemap, tone, relief, onView, onClick, onMap, label = 'Map', className = '', children }) {
  const container = useRef(null);
  const [map, setMap] = useState(null);
  const [styleKey, setStyleKey] = useState(0);
  const callbacks = useRef({});
  callbacks.current = { onView, onClick };

  useEffect(() => {
    const m = new maplibregl.Map({
      container: container.current,
      style: witchStyle({ basemap, tone, relief }),
      center: [center[1], center[0]],
      zoom,
      minZoom: 1,
      maxZoom: 16,
      attributionControl: { compact: true },
      dragRotate: false,
      pitchWithRotate: false,
      fadeDuration: prefersReducedMotion() ? 0 : 300,
      renderWorldCopies: true,
    });
    m.touchZoomRotate.disableRotation();
    m.keyboard.disableRotation?.();
    m.addControl(new maplibregl.ScaleControl({ unit: 'imperial' }), 'bottom-left');
    m.on('style.load', () => setStyleKey((k) => k + 1));
    m.on('moveend', () => callbacks.current.onView?.(viewOf(m)));
    m.on('load', () => callbacks.current.onView?.(viewOf(m)));
    m.on('click', (e) => {
      // A click on a clickable layer belongs to that layer; open map gets the point.
      const layers = [...clickableLayers(m)].filter((id) => m.getLayer(id));
      if (layers.length && m.queryRenderedFeatures(e.point, { layers }).length) return;
      callbacks.current.onClick?.({ lat: e.lngLat.lat, lon: e.lngLat.wrap().lng });
    });
    setMap(m);
    onMap?.(m);
    // TEMP while the rebuild is behind its test flag: inspect from the console.
    if (localStorage.getItem('ww.gl') === '1') window.__wwMap = m;
    return () => m.remove();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Swap the style when the basemap, theme or relief changes.
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    map?.setStyle(witchStyle({ basemap, tone, relief }), { diff: false });
  }, [map, basemap, tone, relief]);

  return (
    <div className={`glmap ${className}`} role="region" aria-label={label}>
      <div ref={container} className="glmap-canvas" />
      <MapContext.Provider value={{ map, styleKey }}>{map && styleKey > 0 && children}</MapContext.Provider>
    </div>
  );
}
