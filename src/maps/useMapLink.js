// Keeps the map view in the page URL (?map=layer~style~lat~lon~zoom) so a
// copied link opens the same view. Other query parameters are left alone.
const KEY = 'map';

export function readMapLink() {
  try {
    const raw = new URLSearchParams(window.location.search).get(KEY);
    if (!raw) return null;
    const [layer, style, lat, lon, zoom] = raw.split('~');
    const view = { lat: Number(lat), lon: Number(lon), zoom: Number(zoom) };
    const hasView = [view.lat, view.lon, view.zoom].every(Number.isFinite);
    return { layer, style, ...(hasView ? view : {}) };
  } catch {
    return null;
  }
}

export function writeMapLink({ layer, style, lat, lon, zoom }) {
  const url = new URL(window.location.href);
  url.searchParams.set(KEY, [layer, style, lat.toFixed(3), lon.toFixed(3), Math.round(zoom)].join('~'));
  window.history.replaceState(window.history.state, '', url);
  return url.toString();
}
