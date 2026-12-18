// Which chart cards the Data Deck shows: one per data type, for the layers
// that are on, in the layer panel's order. Two layers that share a data type
// (Rain and the flash flood outlook both want rain) share its card.
import { ALL_LAYERS } from '../layers.js';

/** Card ids for each layer. */
export const LAYER_CARDS = {
  rain: ['precip'],
  clouds: ['clouds', 'uv'],
  snow: ['snow'],
  wind: ['wind', 'pressure'],
  fronts: ['pressure'],
  temperature: ['temperature', 'humidity'],
  stations: ['temperature'],
  ocean: ['marine'],
  alerts: ['alerts'],
  reports: ['reports'],
  fires: ['fires'],
  fireDanger: ['fireDanger'],
  quakes: ['quakes'],
  severe: ['precip'],
  fireOutlook: ['fireDanger'],
  floodOutlook: ['precip'],
  smoke: ['aqi'],
  air: ['aqi', 'airMonitors', 'pollen'],
  water: ['river', 'reservoirs'],
  tides: ['marine'],
  snowpack: ['snowpack'],
  drought: ['drought'],
};

/** Where each card's numbers come from: a name for people, provider ids for the "updated" time. */
export const CARD_SOURCES = {
  temperature: { name: 'Open-Meteo forecast and ECMWF ensemble', providers: ['open-meteo-forecast'] },
  humidity: { name: 'Open-Meteo forecast', providers: ['open-meteo-forecast'] },
  precip: { name: 'Open-Meteo forecast', providers: ['open-meteo-forecast'] },
  wind: { name: 'Open-Meteo forecast', providers: ['open-meteo-forecast'] },
  pressure: { name: 'Open-Meteo forecast', providers: ['open-meteo-forecast'] },
  clouds: { name: 'Open-Meteo forecast', providers: ['open-meteo-forecast'] },
  uv: { name: 'Open-Meteo forecast', providers: ['open-meteo-forecast'] },
  snow: { name: 'Open-Meteo forecast', providers: ['open-meteo-forecast'] },
  fireDanger: { name: 'Open-Meteo forecast (Fosberg index)', providers: ['open-meteo-forecast'] },
  aqi: { name: 'Open-Meteo air quality (CAMS)', providers: ['open-meteo-air'] },
  pollen: { name: 'Open-Meteo air quality (CAMS, Europe)', providers: ['open-meteo-air'] },
  marine: { name: 'Open-Meteo Marine and NOAA CO-OPS', providers: ['open-meteo-marine', 'noaa-tides'] },
  river: { name: 'NOAA NWPS and GloFAS', providers: ['noaa-water', 'open-meteo-flood'] },
  drought: { name: 'US Drought Monitor', providers: ['usdm'] },
  alerts: { name: 'NOAA National Weather Service', providers: ['nws-alerts'] },
  reports: { name: 'NOAA National Weather Service', providers: ['nws-lsr'] },
  fires: { name: 'NIFC WFIGS', providers: ['nifc-wfigs'] },
  quakes: { name: 'USGS', providers: ['usgs-quakes'] },
  airMonitors: { name: 'EPA AirNow', providers: ['airnow'] },
  reservoirs: { name: 'Reservoir operators', providers: [] },
  snowpack: { name: 'NRCS SNOTEL', providers: [] },
  profile: { name: 'Elevation: Open-Meteo', providers: [] },
};

const ORDER = ALL_LAYERS.map((l) => l.id);

/** The cards for these layers, in panel order, each once. With no layers, the terrain profile. */
export function deckCards(layers) {
  const on = ORDER.filter((id) => id !== 'none' && layers.includes(id));
  const ids = [...new Set(on.flatMap((id) => LAYER_CARDS[id] ?? []))];
  return ids.length || on.length ? ids : ['profile'];
}

/** The layers that are on and bring this card. */
export const cardLayers = (id, layers) => layers.filter((l) => LAYER_CARDS[l]?.includes(id));
