import { useEffect, useMemo, useState } from 'react';
import { getRainViewerFrames, getUSRadarFrames } from '../../data/providers/radar';
import { freshTiles, RequestBudget, tilesCovering, tileZoom } from '../../data/providers/tileBudget';
import { styleReady, useGLMap } from './GLMap.jsx';
import { WEATHER_ANCHOR } from './witchStyle.js';
import { useRefreshKey } from '../refresh.js';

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
 * Asks again when radar (or the whole map) is refreshed, keeping the old
 * frames on screen meanwhile. Returns { frames, region, error, loading }.
 */
export function useRadarFrames(view, enabled = true) {
  const region = view && inConus(view.lat, view.lon) ? 'us' : 'world';
  const refreshKey = useRefreshKey('radar');
  const [state, setState] = useState({ frames: null, region, error: null, loading: false });
  useEffect(() => {
    if (!enabled || !view) return undefined;
    let live = true;
    setState((s) => ({ ...s, loading: true }));
    (region === 'us' ? getUSRadarFrames() : getRainViewerFrames())
      .then((frames) => live && setState({ frames, region, error: null, loading: false }))
      .catch((error) => live && setState({ frames: null, region, error, loading: false }));
    return () => {
      live = false;
    };
  }, [region, enabled, Boolean(view), refreshKey]); // eslint-disable-line react-hooks/exhaustive-deps
  return state.region === region ? state : { frames: null, region, error: null, loading: Boolean(enabled && view) };
}

const PRELOAD = 2; // frames after the current one that load tiles ahead of time
const sourceId = (i) => `radar-${i}`;

// RainViewer allows 100 requests a minute per IP. Its tiles go through this
// budget (80, leaving room for the frame list and a second map); tiles this
// page already fetched are cached for two days and cost nothing. Shared by
// every map on the page, since they share the reader's IP.
const rainviewerBudget = new RequestBudget(80, 60_000);
const fetchedTiles = new Set();
// Frames whose tiles have been asked for in the current view: playback waits for these.
const readyFrames = new Set();

/** Whether a RainViewer frame is on the map for the current view (playback holds until it is). */
export const radarFrameReady = (url) => readyFrames.has(url);

const budgeted = (frames) => frames?.[0]?.source === 'rainviewer';

/** The tiles a frame covers in the map's current view. */
function covering(map, frame) {
  const b = map.getBounds();
  return tilesCovering({ west: b.getWest(), south: b.getSouth(), east: b.getEast(), north: b.getNorth() }, tileZoom(map.getZoom(), frame.maxZoom));
}

/** Tiles a frame needs for the map's current view that this page hasn't fetched. */
const freshFor = (map, frame) => freshTiles(fetchedTiles, frame.url, covering(map, frame));

function spendOn(frame, fresh) {
  rainviewerBudget.spend(fresh.length);
  for (const t of fresh) fetchedTiles.add(`${frame.url}|${t}`);
}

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
 *
 * RainViewer frames are budgeted: a frame is added only when its new tiles
 * fit the minute's budget (playback holds on it until then). A loaded frame
 * stays until the reader moves the map, so one view costs each frame's tiles
 * once; after a move, only the frame on screen reloads at once.
 */
export default function RadarLayer({ frames, index, opacity = 0.8 }) {
  const { map, styleKey } = useGLMap();
  const [loaded, setLoaded] = useState(() => new Set());
  const [tick, setTick] = useState(0); // re-runs the add step when the budget frees up or the view moves
  const key = useMemo(() => (frames ?? []).map((f) => f.url).join('|'), [frames]);
  const limited = budgeted(frames);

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
    const add = (f, i) => {
      map.addSource(sourceId(i), { type: 'raster', tiles: [f.url], tileSize: 256, maxzoom: f.maxZoom, attribution: RADAR_CREDIT[f.source] });
      map.addLayer(
        {
          id: sourceId(i),
          type: 'raster',
          source: sourceId(i),
          paint: { 'raster-opacity': 0, 'raster-fade-duration': 0, 'raster-resampling': 'linear' },
        },
        map.getLayer(WEATHER_ANCHOR) ? WEATHER_ANCHOR : undefined
      );
    };
    if (!limited) {
      frames.forEach((f, i) => {
        if (wanted.has(i) && !map.getSource(sourceId(i))) add(f, i);
      });
      return undefined;
    }

    // Budgeted: add wanted frames nearest the current one first, while the budget allows.
    const order = [...wanted].sort((a, b) => ((a - index + frames.length) % frames.length) - ((b - index + frames.length) % frames.length));
    for (const i of order) {
      const f = frames[i];
      if (map.getSource(sourceId(i))) continue;
      const fresh = freshFor(map, f);
      if (!rainviewerBudget.allows(fresh.length)) {
        const timer = setTimeout(() => setTick((t) => t + 1), rainviewerBudget.waitMs(fresh.length));
        return () => clearTimeout(timer);
      }
      spendOn(f, fresh);
      add(f, i);
      readyFrames.add(f.url);
    }
    return undefined;
  }, [map, styleKey, key, wanted, tick]); // eslint-disable-line react-hooks/exhaustive-deps

  // Budgeted: after a pan or zoom that changes the tiles in view, only the
  // frame on screen keeps its layer (its new tiles are spent, since the
  // reader moved the map); the rest come back through the budget.
  useEffect(() => {
    if (!map || !limited || !frames?.length) return undefined;
    let view = covering(map, frames[0]).join(' ');
    const moved = () => {
      if (!styleReady(map)) return;
      const now = covering(map, frames[0]).join(' ');
      if (now === view) return;
      view = now;
      frames.forEach((f, i) => {
        if (!map.getLayer(sourceId(i))) return;
        if (i === index) {
          spendOn(f, freshFor(map, f));
          return;
        }
        map.removeLayer(sourceId(i));
        map.removeSource(sourceId(i));
        readyFrames.delete(f.url);
      });
      setTick((t) => t + 1);
    };
    map.on('moveend', moved);
    return () => map.off('moveend', moved);
  }, [map, limited, key, index]); // eslint-disable-line react-hooks/exhaustive-deps

  // Remove all frames when the frame list changes or the layer goes away.
  useEffect(() => {
    if (!map || !frames?.length) return undefined;
    const n = frames.length;
    const urls = frames.map((f) => f.url);
    return () => {
      for (const u of urls) readyFrames.delete(u);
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
