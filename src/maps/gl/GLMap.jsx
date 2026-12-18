import { createContext, useContext, useEffect, useId, useRef, useState } from 'react';
import * as maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import './glmap.css';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import { DEM_SOURCE, witchStyle } from './witchStyle.js';

// MapLibre looks for its worker beside its own file, which bundling renames;
// point it at the copy Vite ships.
maplibregl.setWorkerUrl(workerUrl);

/**
 * Whether the map's style can take sources and layers now. While a new style
 * loads (basemap, theme or relief change), MapLibre throws on any add or
 * remove; the old style's pieces are gone anyway, and 'style.load' bumps
 * styleKey so every layer re-adds itself. `_loaded` is the flag MapLibre's
 * own check reads (isStyleLoaded() also waits for tiles, which is too strict).
 */
export const styleReady = (map) => Boolean(map?.style?._loaded);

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
 *   terrain:                 3D terrain, tilted, and the map may turn (default flat)
 *   exaggeration:            terrain height multiplier in 3D
 *   imperial:                scale bar in miles (else kilometres)
 *   follow:                  another map to mirror (for the compare side): this one then takes no input
 *   label:                   accessible name for the map
 *   status:                  what the map shows now, read by screen readers when it changes
 */
export default function GLMap({ center, zoom = 6, minZoom = 1, maxZoom = 16, basemap, tone, relief, terrain = false, exaggeration = 1.4, imperial = true, follow = null, onView, onClick, onMap, label = 'Map', status = '', className = '', children }) {
  const container = useRef(null);
  const ids = useId();
  const hintId = `${ids}-hint`;
  const statusId = `${ids}-status`;
  const [map, setMap] = useState(null);
  const [styleKey, setStyleKey] = useState(0);
  const callbacks = useRef({});
  const swapping = useRef(false); // a new style is loading: nothing can be added until it has
  callbacks.current = { onView, onClick };

  useEffect(() => {
    const m = new maplibregl.Map({
      container: container.current,
      style: witchStyle({ basemap, tone, relief }),
      center: [center[1], center[0]],
      zoom,
      minZoom,
      maxZoom,
      attributionControl: { compact: true },
      dragRotate: false,
      pitchWithRotate: false,
      fadeDuration: prefersReducedMotion() ? 0 : 300,
      renderWorldCopies: true,
      interactive: !follow,
    });
    m.touchZoomRotate.disableRotation();
    m.keyboard.disableRotation?.();
    m.on('style.load', () => {
      swapping.current = false;
      setStyleKey((k) => k + 1);
    });
    m.on('moveend', () => callbacks.current.onView?.(viewOf(m)));
    m.on('load', () => callbacks.current.onView?.(viewOf(m)));
    // On a narrow map the open credits cover a third of it: start them behind
    // the ⓘ button (MapLibre otherwise opens them until the first drag).
    const collapseCredits = () => {
      const attrib = m.getContainer().querySelector('.maplibregl-ctrl-attrib.maplibregl-compact-show');
      if (!attrib) return;
      if (m.getContainer().clientWidth < 640) {
        attrib.classList.remove('maplibregl-compact-show');
        attrib.removeAttribute('open');
      }
      m.off('styledata', collapseCredits);
      m.off('sourcedata', collapseCredits);
    };
    m.on('styledata', collapseCredits);
    m.on('sourcedata', collapseCredits);
    m.on('click', (e) => {
      // A click on a clickable layer belongs to that layer; open map gets the point.
      const layers = [...clickableLayers(m)].filter((id) => m.getLayer(id));
      if (layers.length && m.queryRenderedFeatures(e.point, { layers }).length) return;
      callbacks.current.onClick?.({ lat: e.lngLat.lat, lon: e.lngLat.wrap().lng });
    });
    // MapLibre watches its container's size; a phone turning sideways can
    // settle after that, so measure again once the rotation is done.
    const onRotate = () => setTimeout(() => m.resize(), 250);
    window.addEventListener('orientationchange', onRotate);
    setMap(m);
    onMap?.(m);
    return () => {
      window.removeEventListener('orientationchange', onRotate);
      m.remove();
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Swap the style when the basemap, theme or relief changes. The map was
  // built with the first one, so compare against what it has rather than
  // skipping the first run (which, with map still null, let the next run
  // reload the same style on every mount).
  const applied = useRef(`${basemap}|${tone}|${relief}`);
  useEffect(() => {
    const want = `${basemap}|${tone}|${relief}`;
    if (!map || applied.current === want) return;
    applied.current = want;
    swapping.current = true;
    map.setStyle(witchStyle({ basemap, tone, relief }), { diff: false });
  }, [map, basemap, tone, relief]);

  // Scale bar in the reader's units.
  useEffect(() => {
    if (!map || follow) return undefined;
    const scale = new maplibregl.ScaleControl({ unit: imperial ? 'imperial' : 'metric' });
    map.addControl(scale, 'bottom-left');
    return () => {
      // On unmount the map itself is removed first, taking its controls with it.
      if (map.style) map.removeControl(scale);
    };
  }, [map, imperial, follow]);

  // The compare side mirrors the main map's camera.
  useEffect(() => {
    if (!map || !follow) return undefined;
    const sync = () => map.jumpTo({ center: follow.getCenter(), zoom: follow.getZoom(), bearing: follow.getBearing(), pitch: follow.getPitch() });
    sync();
    follow.on('move', sync);
    return () => follow.off('move', sync);
  }, [map, follow]);

  // The canvas is MapLibre's focusable region: give it our name and say how to use it.
  useEffect(() => {
    const canvas = map?.getCanvas();
    if (!canvas) return;
    if (follow) {
      // The compare side is a picture of the same place: keep it out of the tab order.
      canvas.setAttribute('tabindex', '-1');
      canvas.setAttribute('aria-hidden', 'true');
      return;
    }
    canvas.setAttribute('aria-label', label);
    canvas.setAttribute('aria-roledescription', 'map');
    canvas.setAttribute('aria-describedby', `${hintId} ${statusId}`);
  }, [map, label, hintId, statusId, follow]);

  // 3D terrain: its own DEM source (MapLibre advises not sharing the hill-shade one),
  // re-added after every style swap.
  useEffect(() => {
    if (!map || !styleKey || swapping.current) return; // runs again once the new style loads
    const duration = prefersReducedMotion() ? 0 : 600;
    if (terrain) {
      if (!map.getSource('terrain-dem')) map.addSource('terrain-dem', { ...DEM_SOURCE });
      map.setTerrain({ source: 'terrain-dem', exaggeration });
      if (map.getPitch() < 10 && !follow) map.easeTo({ pitch: 55, duration });
      if (!follow) {
        map.dragRotate.enable();
        map.touchZoomRotate.enableRotation();
        map.keyboard.enableRotation?.();
      }
    } else {
      if (!follow) {
        map.dragRotate.disable();
        map.touchZoomRotate.disableRotation();
        map.keyboard.disableRotation?.();
        if (map.getBearing()) map.easeTo({ bearing: 0, duration });
      }
      // A style swap may already have dropped the terrain; the tilt stays until we flatten it.
      if (map.getTerrain()) map.setTerrain(null);
      if (map.getPitch() > 0) map.easeTo({ pitch: 0, duration });
    }
  }, [map, styleKey, terrain, exaggeration, follow]);

  return (
    <div className={`glmap ${className}`}>
      <div ref={container} className="glmap-canvas" />
      <p id={hintId} className="visually-hidden">
        Arrow keys pan, plus and minus zoom.
      </p>
      <p id={statusId} className="visually-hidden" aria-live="polite">
        {status}
      </p>
      <MapContext.Provider value={{ map, styleKey }}>{map && styleKey > 0 && children}</MapContext.Provider>
    </div>
  );
}

/**
 * An HTML panel over the map. At the bottom, it lifts the map's own
 * attribution and scale above itself so they stay readable.
 */
export function MapPanel({ position = 'bottom', className = '', children }) {
  const ref = useRef(null);
  useEffect(() => {
    const panel = ref.current;
    const host = panel?.closest('.glmap');
    if (position !== 'bottom' || !host || typeof ResizeObserver !== 'function') return undefined;
    const fit = () => {
      const gap = host.getBoundingClientRect().bottom - panel.getBoundingClientRect().top;
      host.style.setProperty('--panel-bottom', `${Math.max(0, Math.ceil(gap)) + 4}px`);
    };
    const watch = new ResizeObserver(fit);
    watch.observe(panel);
    watch.observe(host);
    fit();
    return () => {
      watch.disconnect();
      host.style.removeProperty('--panel-bottom');
    };
  }, [position]);
  return (
    <div ref={ref} className={`map-overlay map-overlay-${position} ${className}`}>
      {children}
    </div>
  );
}
