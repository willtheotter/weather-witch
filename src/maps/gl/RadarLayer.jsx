import { useEffect, useMemo, useState } from 'react';
import { getRainViewerFrames, getUSRadarFrames } from '../../data/providers/radar';
import { styleReady, useGLMap } from './GLMap.jsx';
import { WEATHER_ANCHOR } from './witchStyle.js';

export const RADAR_CREDIT = {
  'iem-radar': 'Radar: NOAA NEXRAD via <a href="https://mesonet.agron.iastate.edu/" target="_blank" rel="noopener">Iowa Environmental Mesonet</a>, Iowa State University',
  'iem-hrrr':
    'Future radar: NOAA HRRR model via <a href="https://mesonet.agron.iastate.edu/" target="_blank" rel="noopener">Iowa Environmental Mesonet</a>, Iowa State University',
  rainviewer: 'Weather data by <a href="https://www.rainviewer.com/" target="_blank" rel="noopener">RainViewer</a>',
};

/** Lower 48 states, where IEM's NEXRAD mosaic and HRRR cover. */
export const inConus = (lat, lon) => lat >= 24 && lat <= 50 && lon >= -125.5 && lon <= -66;

/**
 * Radar frames for where the map is looking: NEXRAD's last 55 minutes plus
 * HRRR's next 3 hours over the US, RainViewer's last 2 hours elsewhere.
 * Returns { frames, region, error }.
 */
export function useRadarFrames(view, enabled = true) {
  const region = view && inConus(view.lat, view.lon) ? 'us' : 'world';
  const [state, setState] = useState({ frames: null, region, error: null });
  useEffect(() => {
    if (!enabled || !view) return undefined;
    let live = true;
    (region === 'us' ? getUSRadarFrames() : getRainViewerFrames())
      .then((frames) => live && setState({ frames, region, error: null }))
      .catch((error) => live && setState({ frames: null, region, error }));
    return () => {
      live = false;
    };
  }, [region, enabled, Boolean(view)]); // eslint-disable-line react-hooks/exhaustive-deps
  return state.region === region ? state : { frames: null, region, error: null };
}

const PRELOAD = 2; // frames after the current one that load tiles ahead of time
const sourceId = (i) => `radar-${i}`;

// Rough radar intensity key. NEXRAD (US) and RainViewer (elsewhere) use
// slightly different palettes, so this reads as light to severe, not exact dBZ.
export const RADAR_LEGEND = [
  { color: '#5fd3b5', label: 'Very light' },
  { color: '#3fbf5f', label: 'Light' },
  { color: '#f2d33a', label: 'Moderate' },
  { color: '#f2952a', label: 'Heavy' },
  { color: '#e3402f', label: 'Very heavy' },
  { color: '#c84fd8', label: 'Extreme, hail likely' },
];

/**
 * The radar loop as one raster layer per frame. Only the current frame is
 * visible; the next couple load tiles in the background so playback is
 * smooth, and the rest stay unloaded until they come close.
 */
export default function RadarLayer({ frames, index, opacity = 0.8 }) {
  const { map, styleKey } = useGLMap();
  const [loaded, setLoaded] = useState(() => new Set());
  const key = useMemo(() => (frames ?? []).map((f) => f.url).join('|'), [frames]);

  // Frames worth having on the map: current, the next few, and any already loaded.
  const wanted = useMemo(() => {
    const n = frames?.length ?? 0;
    const want = new Set(loaded);
    for (let k = 0; k <= PRELOAD && n; k++) want.add((index + k) % n);
    return want;
  }, [frames, index, loaded]);

  useEffect(() => setLoaded(new Set()), [key]);
  useEffect(() => {
    if (wanted.size !== loaded.size) setLoaded(wanted);
  }, [wanted, loaded]);

  // Add sources and layers as frames become wanted; remove everything on change.
  useEffect(() => {
    if (!map || !frames?.length || !styleReady(map)) return undefined; // re-runs when the style loads
    const ids = [];
    frames.forEach((f, i) => {
      const id = sourceId(i);
      ids.push(id);
      if (!wanted.has(i) || map.getSource(id)) return;
      map.addSource(id, { type: 'raster', tiles: [f.url], tileSize: 256, maxzoom: f.maxZoom, attribution: RADAR_CREDIT[f.source] });
      map.addLayer(
        {
          id,
          type: 'raster',
          source: id,
          paint: { 'raster-opacity': 0, 'raster-fade-duration': 0, 'raster-resampling': 'linear' },
        },
        map.getLayer(WEATHER_ANCHOR) ? WEATHER_ANCHOR : undefined
      );
    });
    return undefined;
  }, [map, styleKey, key, wanted]); // eslint-disable-line react-hooks/exhaustive-deps

  // Remove all frames when the frame list changes or the layer goes away.
  useEffect(() => {
    if (!map || !frames?.length) return undefined;
    const n = frames.length;
    return () => {
      if (!styleReady(map)) return;
      for (let i = 0; i < n; i++) {
        if (map.getLayer(sourceId(i))) map.removeLayer(sourceId(i));
        if (map.getSource(sourceId(i))) map.removeSource(sourceId(i));
      }
    };
  }, [map, styleKey, key]); // eslint-disable-line react-hooks/exhaustive-deps

  // Show only the current frame.
  useEffect(() => {
    if (!map || !frames?.length || !styleReady(map)) return;
    frames.forEach((_, i) => {
      if (map.getLayer(sourceId(i))) map.setPaintProperty(sourceId(i), 'raster-opacity', i === index ? opacity : 0);
    });
  }, [map, styleKey, key, index, opacity, wanted]); // eslint-disable-line react-hooks/exhaustive-deps

  return null;
}
