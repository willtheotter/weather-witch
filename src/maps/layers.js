// Map layers, grouped for the control panel (its order is the number keys' order).
export const LAYER_GROUPS = [
  {
    id: 'precip',
    label: 'Precipitation',
    layers: [
      { id: 'rain', label: 'Rain' },
      { id: 'clouds', label: 'Clouds' },
      { id: 'snow', label: 'Snow depth' },
    ],
  },
  {
    id: 'wind',
    label: 'Wind & Fronts',
    layers: [
      { id: 'wind', label: 'Wind' },
      { id: 'fronts', label: 'Fronts' },
    ],
  },
  {
    id: 'temperature',
    label: 'Temperature',
    layers: [
      { id: 'temperature', label: 'Temperature' },
      { id: 'stations', label: 'Stations' },
      { id: 'ocean', label: 'Ocean' },
    ],
  },
  {
    id: 'hazards',
    label: 'Hazards',
    layers: [
      { id: 'alerts', label: 'Alerts' },
      { id: 'reports', label: 'Storm reports' },
      { id: 'fires', label: 'Fires' },
      { id: 'fireDanger', label: 'Fire danger' },
      { id: 'quakes', label: 'Earthquakes' },
    ],
  },
  {
    id: 'outlooks',
    label: 'Outlooks (US)',
    layers: [
      { id: 'severe', label: 'Severe storms' },
      { id: 'fireOutlook', label: 'Fire weather' },
      { id: 'floodOutlook', label: 'Flash floods' },
    ],
  },
  {
    id: 'environment',
    label: 'Environment',
    layers: [
      { id: 'smoke', label: 'Smoke' },
      { id: 'air', label: 'Air monitors' },
      { id: 'water', label: 'Water' },
      { id: 'tides', label: 'Tides' },
      { id: 'snowpack', label: 'Snowpack' },
      { id: 'drought', label: 'Drought' },
    ],
  },
];

export const NONE = { id: 'none', label: 'Map only' };
export const SATELLITE = { id: 'satellite', label: 'Satellite photo' };

export const ALL_LAYERS = [...LAYER_GROUPS.flatMap((g) => g.layers), NONE];
export const isLayer = (id) => ALL_LAYERS.some((l) => l.id === id);
export const layerLabel = (id) => [...ALL_LAYERS, SATELLITE].find((l) => l.id === id)?.label ?? id;

// What the swipe comparison can put on the right-hand side.
export const COMPARE_CHOICES = [SATELLITE, ...LAYER_GROUPS.flatMap((g) => g.layers)];
