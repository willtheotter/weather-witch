// Which layers are on: an ordered list of layer ids, plus the rules for
// changing it. Kept apart from React so the rules are easy to test.
import { ALL_LAYERS, NONE, isLayer, layerLabel } from './layers.js';

/** Forecast grids share one map source and one data request, so one shows at a time. */
export const GRID_LAYERS = new Set(['temperature', 'smoke', 'snow', 'fireDanger', 'ocean']);
/** Layers that step by day: fronts (now, then days 1-3) and the risk outlooks (days 1-3). */
export const STEPPED_LAYERS = new Set(['fronts', 'severe', 'fireOutlook', 'floodOutlook']);
/** Layers with a time axis. */
export const isAnimated = (id) => id === 'rain' || STEPPED_LAYERS.has(id) || GRID_LAYERS.has(id);

const ORDER = new Map(ALL_LAYERS.map((l, i) => [l.id, i]));

/** Known ids, without repeats or "Map only", in the panel's order, and at most one grid. */
export function normalizeLayers(ids) {
  const seen = new Set();
  let grid = null;
  // Later ids win the single grid slot, so a freshly added grid replaces the old one.
  for (const id of [...ids].reverse()) {
    if (!isLayer(id) || id === NONE.id || seen.has(id)) continue;
    if (GRID_LAYERS.has(id)) {
      if (grid) continue;
      grid = id;
    }
    seen.add(id);
  }
  return [...seen].sort((a, b) => ORDER.get(a) - ORDER.get(b));
}

/**
 * Turns `id` on or off. Returns { layers, said } where `said` is a sentence
 * for screen readers, naming a grid that turning `id` on replaced.
 */
export function toggleLayer(layers, id) {
  if (layers.includes(id)) return { layers: layers.filter((l) => l !== id), said: `${layerLabel(id)} off.` };
  const replaced = GRID_LAYERS.has(id) ? layers.find((l) => GRID_LAYERS.has(l)) : null;
  const next = normalizeLayers([...layers, id]);
  return { layers: next, said: `${layerLabel(id)} on${replaced ? `, replacing ${layerLabel(replaced)}` : ''}.` };
}

/** Just this layer ("Map only" clears them all). */
export const onlyLayer = (id) => (id === NONE.id ? [] : normalizeLayers([id]));

/** The list as a URL parameter value ("rain,alerts"; "none" when empty). */
export const formatLayers = (layers) => (layers.length ? layers.join(',') : NONE.id);

/** The `layers` parameter, or null when it's missing or names nothing we know. */
export function parseLayers(value) {
  if (value == null) return null;
  if (value === NONE.id) return [];
  const ids = normalizeLayers(value.split(',').map((s) => s.trim()));
  return ids.length ? ids : null;
}

/**
 * The layer the details, legend focus and chart follow: the one picked last
 * if it's still on, else the last in the list. "none" when nothing is on.
 */
export const focusOf = (layers, picked) => (picked && layers.includes(picked) ? picked : (layers[layers.length - 1] ?? NONE.id));

/** The layer whose frames the time slider shows: the focus if it's animated, else the first that is. */
export const timeDriver = (layers, focus) => (isAnimated(focus) && layers.includes(focus) ? focus : (layers.find(isAnimated) ?? null));
