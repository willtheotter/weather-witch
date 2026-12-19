// Keeps the map view in the page URL so a copied link opens the same view:
//   ?map=layer~style~lat~lon~zoom   (the focus layer; older links have only this)
//   &layers=rain,alerts            (every layer that's on, when there's more than that one)
//   &preset=storm                  (the preset, while all its layers are on)
//   &pt=41.257~-95.935             (the point the Data Deck charts, when one was tapped)
//   &t=1797606000                  (the time slider's frame, unix seconds, when not "now")
// Other query parameters are left alone.
import { formatLayers, parseLayers } from './layerSet.js';
import { presetById, presetLayers } from './presets.js';

const KEY = 'map';
const LAYERS = 'layers';
const PRESET = 'preset';

export function readMapLink() {
  try {
    const params = new URLSearchParams(window.location.search);
    const raw = params.get(KEY);
    const preset = presetById(params.get(PRESET));
    // The layer list wins; a preset alone (?preset=storm) brings its layers.
    const layers = parseLayers(params.get(LAYERS)) ?? (preset ? presetLayers(preset) : null);
    const [ptLat, ptLon] = (params.get('pt') ?? '').split('~').map(Number);
    const t = Number(params.get('t'));
    const extra = {
      ...(layers ? { layers } : {}),
      ...(preset ? { preset: preset.id } : {}),
      ...(Number.isFinite(ptLat) && Number.isFinite(ptLon) && params.get('pt') && Math.abs(ptLat) <= 90 && Math.abs(ptLon) <= 180 ? { pt: { lat: ptLat, lon: ptLon } } : {}),
      ...(params.get('t') && Number.isFinite(t) && t > 0 ? { t } : {}),
    };
    if (!raw) return layers || preset || extra.pt || extra.t ? { ...extra, ...(preset && !params.get(LAYERS) ? { layer: preset.focus } : {}) } : null;
    const [layer, style, lat, lon, zoom] = raw.split('~');
    const view = { lat: Number(lat), lon: Number(lon), zoom: Number(zoom) };
    const hasView = [view.lat, view.lon, view.zoom].every(Number.isFinite);
    return { layer, style, ...extra, ...(hasView ? view : {}) };
  } catch {
    return null;
  }
}

export function writeMapLink({ layer, layers, preset, style, lat, lon, zoom }) {
  const url = new URL(window.location.href);
  url.searchParams.set(KEY, [layer, style, lat.toFixed(3), lon.toFixed(3), Math.round(zoom)].join('~'));
  // A single layer is already in map=, which old readers understand.
  if (layers && !(layers.length === 1 && layers[0] === layer)) url.searchParams.set(LAYERS, formatLayers(layers));
  else url.searchParams.delete(LAYERS);
  if (preset) url.searchParams.set(PRESET, preset);
  else url.searchParams.delete(PRESET);
  window.history.replaceState(window.history.state, '', url);
  return url.toString();
}

/** The Data Deck's point and the slider's time; null removes them. */
export function writeMapMoment({ pt, t }) {
  const url = new URL(window.location.href);
  if (pt) url.searchParams.set('pt', `${pt.lat.toFixed(3)}~${pt.lon.toFixed(3)}`);
  else url.searchParams.delete('pt');
  if (t) url.searchParams.set('t', String(Math.round(t)));
  else url.searchParams.delete('t');
  if (url.toString() !== window.location.href) window.history.replaceState(window.history.state, '', url);
}
