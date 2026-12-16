// NASA EONET: natural events worldwide (wildfires, severe storms, volcanoes,
// floods, dust, sea ice…), curated from NASA and partner sources.
import { getJSON } from './http.js';

const EONET = 'https://eonet.gsfc.nasa.gov/api/v3/events';

export const EONET_CATEGORIES = {
  wildfires: 'Wildfires',
  severeStorms: 'Severe storms',
  volcanoes: 'Volcanoes',
  floods: 'Floods',
  earthquakes: 'Earthquakes',
  drought: 'Drought',
  dustHaze: 'Dust and haze',
  landslides: 'Landslides',
  snow: 'Snow',
  tempExtremes: 'Temperature extremes',
  seaLakeIce: 'Sea and lake ice',
  waterColor: 'Water color',
  manmade: 'Human-caused',
};

// Which EONET categories belong to each hazard on the page.
export const EONET_FOR_HAZARD = {
  wildfire: ['wildfires'],
  hurricane: ['severeStorms'],
  tornado: ['severeStorms'],
  volcano: ['volcanoes'],
  flood: ['floods'],
  winter: ['snow'],
  heat: ['tempExtremes'],
  drought: ['drought'],
  quakes: ['earthquakes', 'landslides'],
};

/** Open events from the last 30 days, each reduced to its latest position. */
export async function getEonetEvents() {
  const data = await getJSON(EONET, { status: 'open', days: 30, limit: 500 }, { ttl: 30 * 60 * 1000, retries: 1 });
  return (data?.events ?? [])
    .map((e) => {
      const points = (e.geometry ?? []).filter((g) => g.type === 'Point' && Array.isArray(g.coordinates));
      const last = points[points.length - 1];
      if (!last) return null;
      return {
        id: e.id,
        title: e.title,
        category: e.categories?.[0]?.id,
        categoryLabel: EONET_CATEGORIES[e.categories?.[0]?.id] ?? e.categories?.[0]?.title,
        date: last.date,
        longitude: last.coordinates[0],
        latitude: last.coordinates[1],
        magnitude: last.magnitudeValue ? `${last.magnitudeValue} ${last.magnitudeUnit ?? ''}`.trim() : null,
        url: e.sources?.[0]?.url ?? null,
      };
    })
    .filter(Boolean);
}
