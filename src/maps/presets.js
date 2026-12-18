// One-tap sets of layers for a kind of weather. A preset is a starting point:
// people can still turn layers on and off on top of it. It stays "on" (and
// in the link as &preset=…) while every one of its layers is on.
import { normalizeLayers } from './layerSet.js';
import { layerLabel } from './layers.js';

export const PRESETS = [
  { id: 'storm', label: 'Storm', layers: ['rain', 'alerts', 'reports', 'fronts', 'severe'], focus: 'rain', about: 'Radar, watches and warnings, the last day’s storm reports, fronts, and the severe storm outlook.' },
  { id: 'wind', label: 'Wind & Fronts', layers: ['wind', 'fronts'], focus: 'wind', about: 'Wind flow with fronts, highs and lows.' },
  { id: 'fire', label: 'Fire & Air', layers: ['fires', 'smoke', 'air', 'alerts', 'fireOutlook'], focus: 'fires', about: 'Fires and hotspots, smoke, air monitors, the fire weather outlook, and alerts such as red flag warnings.' },
  { id: 'water', label: 'Water', layers: ['rain', 'water', 'floodOutlook', 'tides'], focus: 'water', about: 'Radar, the flash flood outlook, river gauges, flooding and reservoirs, and coastal tides.' },
  { id: 'temperature', label: 'Temperature', layers: ['temperature', 'stations'], focus: 'temperature', about: 'The temperature forecast, with what each weather station measured last.' },
];

export const presetById = (id) => PRESETS.find((p) => p.id === id) ?? null;

/** The preset's layers, in the panel's order. */
export const presetLayers = (preset) => normalizeLayers(preset.layers);

/** True while every layer of the preset is on (extra layers are fine). */
export const presetIsOn = (preset, layers) => Boolean(preset) && preset.layers.every((id) => layers.includes(id));

/** "Storm preset: Rain, Alerts and Fronts." */
export function presetSaid(preset) {
  const names = presetLayers(preset).map(layerLabel);
  const list = names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : names[0];
  return `${preset.label} preset: ${list}.`;
}
