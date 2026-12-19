// Shared temperature grids from the Worker (/grids/temperature, refreshed
// every 2 hours by its cron). The Temperature map reads one of these when it
// covers the view at enough detail, so visitors don't each spend Open-Meteo
// calls; otherwise it asks for its own lattice as before.
import { api } from '../data/providers/backend';
import { MINUTE } from '../data/providers/core/provider';

// Mirrors worker/src/grids.js GRID_SETS (finest first here).
export const SHARED_SETS = [
  { id: 'socal-1', south: 31, north: 38, west: -122, east: -113, step: 1 },
  { id: 'conus-3', south: 21, north: 54, west: -129, east: -63, step: 3 },
];

/** Spacing of a lattice's points in degrees (their smallest gap in longitude). */
export function spacingOf(points) {
  const lons = [...new Set(points.map((p) => p.lon))].sort((a, b) => a - b);
  let gap = Infinity;
  for (let i = 1; i < lons.length; i++) gap = Math.min(gap, lons[i] - lons[i - 1]);
  return Number.isFinite(gap) ? gap : 0;
}

const inside = (set, p) => p.lat >= set.south && p.lat <= set.north && p.lon >= set.west && p.lon <= set.east;

/**
 * Which shared set answers each point: the finest set fine enough for the view
 * (no coarser than twice its spacing) that holds the view's center, and for
 * points past its edge, the next set that holds them. Null when some point has
 * no set (the view goes live). With `loose`, detail doesn't matter (for when
 * live grids are paused).
 */
export function plan(points, { loose = false } = {}) {
  if (!points.length) return null;
  const spacing = spacingOf(points) || Infinity;
  const lat = points.reduce((a, p) => a + p.lat, 0) / points.length;
  const lon = points.reduce((a, p) => a + p.lon, 0) / points.length;
  const start = SHARED_SETS.findIndex((s) => inside(s, { lat, lon }) && (loose || s.step <= spacing * 2));
  if (start < 0) return null;
  const order = SHARED_SETS.slice(start);
  const which = points.map((p) => order.find((s) => inside(s, p)) ?? null);
  return which.every(Boolean) ? which : null;
}

/** The main set for these points (see plan), or null. */
export const setFor = (points, options) => plan(points, options)?.[0] ?? null;

/** A grid's value at (lat, lon) for hour index k, by bilinear interpolation over its cell centers. */
export function sample(grid, lat, lon, k) {
  const r = (grid.north - grid.step / 2 - lat) / grid.step;
  const c = (lon - (grid.west + grid.step / 2)) / grid.step;
  const r0 = Math.max(0, Math.min(grid.rows - 1, Math.floor(r)));
  const c0 = Math.max(0, Math.min(grid.cols - 1, Math.floor(c)));
  const r1 = Math.min(grid.rows - 1, r0 + 1);
  const c1 = Math.min(grid.cols - 1, c0 + 1);
  const fr = Math.max(0, Math.min(1, r - r0));
  const fc = Math.max(0, Math.min(1, c - c0));
  let sum = 0;
  let weight = 0;
  for (const [rr, cc, w] of [[r0, c0, (1 - fr) * (1 - fc)], [r0, c1, (1 - fr) * fc], [r1, c0, fr * (1 - fc)], [r1, c1, fr * fc]]) {
    const v = grid.values[rr * grid.cols + cc]?.[k];
    if (typeof v === 'number' && w > 0) {
      sum += v * w;
      weight += w;
    }
  }
  if (weight > 0) return sum / weight;
  const v = grid.values[r0 * grid.cols + c0]?.[k];
  return typeof v === 'number' ? v : null;
}

/**
 * The points' next 24 hours from the shared grids, as `{ times, values }` (the
 * shape the map's grids use), or null when they don't cover the view or the
 * Worker hasn't computed them.
 */
export async function sharedTemperature(points, { loose = false, now = Date.now() } = {}) {
  const which = plan(points, { loose });
  if (!which) return null;
  // Finest first: the first is the main set, whose clock the answer follows.
  const ids = SHARED_SETS.map((s) => s.id).filter((id) => which.some((s) => s.id === id));
  let grids;
  try {
    grids = await Promise.all(ids.map((id) => api('/grids/temperature', { set: id }, { ttl: 10 * MINUTE, retries: 0, optional: true })));
  } catch {
    return null;
  }
  if (grids.some((g) => !g?.times?.length)) return null;
  const byId = Object.fromEntries(ids.map((id, i) => [id, grids[i]]));
  const main = byId[ids[0]];
  const from = now / 1000 - 3600;
  const start = Math.max(0, main.times.findIndex((t) => t >= from));
  const times = main.times.slice(start, start + 24);
  if (!times.length) return null;
  const values = points.map((p, i) => {
    const grid = byId[which[i].id];
    // Grids refreshed at different times line up by timestamp.
    const offset = grid === main ? 0 : grid.times.indexOf(times[0]) - start;
    return times.map((_, k) => sample(grid, p.lat, p.lon, start + k + Math.max(0, offset)));
  });
  return { times, values, shared: { sets: ids, updated: main.updated, stale: Boolean(main.stale) } };
}
