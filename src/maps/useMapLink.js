// Keeps the map view in the page URL so a copied link opens the same view:
//   ?map=layer~style~lat~lon~zoom   (the focus layer; older links have only this)
//   &layers=rain,alerts            (every layer that's on, when there's more than that one)
// Other query parameters are left alone.
import { formatLayers, parseLayers } from './layerSet.js';

const KEY = 'map';
const LAYERS = 'layers';

export function readMapLink() {
  try {
    const params = new URLSearchParams(window.location.search);
    const raw = params.get(KEY);
    const layers = parseLayers(params.get(LAYERS));
    if (!raw) return layers ? { layers } : null;
    const [layer, style, lat, lon, zoom] = raw.split('~');
    const view = { lat: Number(lat), lon: Number(lon), zoom: Number(zoom) };
    const hasView = [view.lat, view.lon, view.zoom].every(Number.isFinite);
    return { layer, style, ...(layers ? { layers } : {}), ...(hasView ? view : {}) };
  } catch {
    return null;
  }
}

export function writeMapLink({ layer, layers, style, lat, lon, zoom }) {
  const url = new URL(window.location.href);
  url.searchParams.set(KEY, [layer, style, lat.toFixed(3), lon.toFixed(3), Math.round(zoom)].join('~'));
  // A single layer is already in map=, which old readers understand.
  if (layers && !(layers.length === 1 && layers[0] === layer)) url.searchParams.set(LAYERS, formatLayers(layers));
  else url.searchParams.delete(LAYERS);
  window.history.replaceState(window.history.state, '', url);
  return url.toString();
}
