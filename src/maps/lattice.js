// Sample points for map grids, on a lattice that depends only on the zoom.
// Small pans land on the same points, so the request is identical and comes
// from a cache instead of spending more Open-Meteo calls (each point costs one).

export const MAX_COLS = 12;
export const MAX_ROWS = 9;
const MERC_MAX = 85.05;
const wrapLon = (lon) => ((((lon + 180) % 360) + 360) % 360) - 180;

/**
 * view: { zoom, west, east, south, north } (degrees; east may be < west
 * across the antimeridian). tileSize: 256 for Leaflet zooms, 512 for MapLibre.
 * Cells start about 90 px wide and double until the grid fits 12 × 9.
 * Returns { cols, rows, points: [{lat, lon}] (row by row, north first),
 *   key, west, east, south, north } — the image's edges, east possibly > 180.
 */
export function lattice(view, tileSize = 256) {
  const west = view.west;
  const east = view.east < view.west ? view.east + 360 : view.east;
  let cell = (360 / 2 ** view.zoom) * (90 / tileSize);
  const span = (lo, hi, size) => [Math.floor(lo / size) * size, Math.ceil(hi / size) * size];
  const fit = () => {
    const lon = span(west, east, cell);
    const lat = span(Math.max(-MERC_MAX, view.south), Math.min(MERC_MAX, view.north), cell);
    return { lon, lat };
  };
  let { lon, lat } = fit();
  while (Math.round((lon[1] - lon[0]) / cell) > MAX_COLS || Math.round((lat[1] - lat[0]) / cell) > MAX_ROWS) {
    cell *= 2;
    ({ lon, lat } = fit());
  }
  lat = [Math.max(-MERC_MAX, lat[0]), Math.min(MERC_MAX, lat[1])];
  const cols = Math.max(1, Math.round((lon[1] - lon[0]) / cell));
  const rows = Math.max(1, Math.round((lat[1] - lat[0]) / cell));
  const dLat = (lat[1] - lat[0]) / rows;
  const points = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      points.push({ lat: +(lat[1] - (r + 0.5) * dLat).toFixed(2), lon: +wrapLon(lon[0] + (c + 0.5) * cell).toFixed(2) });
    }
  }
  return { cell, cols, rows, points, key: `${cell}:${lon[0]}:${lat[1]}:${cols}:${rows}`, west: lon[0], east: lon[1], south: lat[0], north: lat[1] };
}

/**
 * The lattice for a view, reusing `previous` while it still covers the view
 * at the same detail, so panning within it costs nothing. A new one gets a
 * cell of margin on each side when that fits, so the next pans stay inside.
 */
export function latticeFor(view, previous, tileSize = 256) {
  const exact = lattice(view, tileSize);
  const east = view.east < view.west ? view.east + 360 : view.east;
  if (
    previous &&
    previous.cell === exact.cell &&
    previous.west <= view.west &&
    previous.east >= east &&
    previous.south <= Math.max(-85.05, view.south) &&
    previous.north >= Math.min(85.05, view.north)
  ) {
    return previous;
  }
  const c = exact.cell;
  const wide = { west: view.west - c, east: east + c };
  const tall = { south: view.south - c, north: view.north + c };
  // Margin both ways if it fits at this detail, else whichever way fits.
  for (const pad of [{ ...wide, ...tall }, tall, wide]) {
    const padded = lattice({ ...view, ...pad }, tileSize);
    if (padded.cell === exact.cell) return padded;
  }
  return exact;
}
