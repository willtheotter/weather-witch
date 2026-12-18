// Where each regional layer has data, and what to show instead elsewhere.
// Radar needs no entry: it switches to RainViewer outside the US itself.
// Rough boxes are enough: the question is only "is the map looking at a
// place this layer covers?", asked of the map's center.

const box = (south, west, north, east) => ({ south, west, north, east });
const US = [
  box(24, -125, 50, -66), // lower 48
  box(51, -180, 72, -129), // Alaska
  box(18, -161, 23, -154), // Hawaii
  box(17, -68, 19, -64), // Puerto Rico and the Virgin Islands
  box(13, 144, 21, 146), // Guam and the Northern Marianas
];
const NORTH_AMERICA = [box(10, -170, 75, -50)];
const WESTERN_US = [box(31, -125, 49, -102), box(51, -180, 72, -129)];

/** Per layer: where it covers, a short name for that, and a global layer to offer elsewhere. */
export const COVERAGE = {
  alerts: { area: US, where: 'the US' },
  reports: { area: US, where: 'the US', instead: 'rain' },
  severe: { area: US, where: 'the US', instead: 'rain' },
  fireOutlook: { area: US, where: 'the US', instead: 'fireDanger' },
  floodOutlook: { area: US, where: 'the US', instead: 'rain' },
  fronts: { area: NORTH_AMERICA, where: 'North America', instead: 'wind' },
  stations: { area: US, where: 'the US', instead: 'temperature' },
  tides: { area: US, where: 'US coasts', instead: 'ocean' },
  water: { area: US, where: 'the US' },
  drought: { area: US, where: 'the US' },
  snowpack: { area: WESTERN_US, where: 'the western US', instead: 'snow' },
};

const inBox = (lat, lon, b) => lat >= b.south && lat <= b.north && lon >= b.west && lon <= b.east;

/** Whether a layer has data where the map is centered (true for global layers). */
export function covers(id, lat, lon) {
  const c = COVERAGE[id];
  return !c || c.area.some((b) => inBox(lat, lon, b));
}

/** Layers that are on but have no data at the map's center ({ lat, lon }, as GLMap's onView gives): [{ id, where, instead }]. */
export function uncovered(layers, view) {
  if (!Number.isFinite(view?.lat) || !Number.isFinite(view?.lon)) return [];
  const lat = view.lat;
  const lon = ((((view.lon + 180) % 360) + 360) % 360) - 180;
  return layers.filter((id) => !covers(id, lat, lon)).map((id) => ({ id, where: COVERAGE[id].where, instead: COVERAGE[id].instead ?? null }));
}
