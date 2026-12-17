import { getJSON } from './http.js';

const MINUTE = 60 * 1000;

// Every active NWS watch, warning and advisory as polygons, including the
// zone-based ones (the NWS GIS service already joins the zone outlines).
const WWA = 'https://mapservices.weather.noaa.gov/eventdriven/rest/services/WWA/watch_warn_adv/MapServer/1/query';

export async function getAlertsInView({ south, west, north, east, width = 800 }, { signal } = {}) {
  // Simplify outlines to roughly one pixel at the current zoom.
  const offset = Math.max((east - west) / width, 0.0005);
  return getJSON(
    WWA,
    {
      where: '1=1',
      geometry: `${west},${south},${east},${north}`,
      geometryType: 'esriGeometryEnvelope',
      inSR: 4326,
      spatialRel: 'esriSpatialRelIntersects',
      outFields: '*',
      outSR: 4326,
      maxAllowableOffset: offset.toFixed(4),
      geometryPrecision: 4,
      f: 'geojson',
    },
    { ttl: 2 * MINUTE, signal }
  );
}

/** Full alert text for one point (US only), from api.weather.gov. */
export async function getAlertsAtPoint(lat, lon) {
  const data = await getJSON(
    'https://api.weather.gov/alerts/active',
    { point: `${lat.toFixed(4)},${lon.toFixed(4)}` },
    { ttl: 2 * MINUTE }
  );
  return (data.features ?? []).map((f) => f.properties ?? {});
}

export function readAlert(props = {}) {
  return {
    type: props.prod_type ?? props.event ?? 'Weather alert',
    expires: props.expiration ?? props.expires ?? props.ends ?? null,
    url: props.url ?? null,
  };
}

// Official NWS hazard colors for the alerts people see most.
const COLORS = {
  'Tornado Warning': '#ff0000',
  'Tornado Watch': '#ffff00',
  'Severe Thunderstorm Warning': '#ffa500',
  'Severe Thunderstorm Watch': '#db7093',
  'Flash Flood Warning': '#8b0000',
  'Flash Flood Watch': '#2e8b57',
  'Flood Warning': '#00ff00',
  'Flood Watch': '#2e8b57',
  'Flood Advisory': '#00ff7f',
  'Red Flag Warning': '#ff1493',
  'Fire Weather Watch': '#ffdead',
  'Extreme Heat Warning': '#c71585',
  'Excessive Heat Warning': '#c71585',
  'Extreme Heat Watch': '#800000',
  'Excessive Heat Watch': '#800000',
  'Heat Advisory': '#ff7f50',
  'High Wind Warning': '#daa520',
  'High Wind Watch': '#b8860b',
  'Wind Advisory': '#d2b48c',
  'Blizzard Warning': '#ff4500',
  'Winter Storm Warning': '#ff69b4',
  'Winter Storm Watch': '#4682b4',
  'Winter Weather Advisory': '#7b68ee',
  'Ice Storm Warning': '#8b008b',
  'Freeze Warning': '#483d8b',
  'Frost Advisory': '#6495ed',
  'Dense Fog Advisory': '#708090',
  'Air Quality Alert': '#808080',
  'Dust Storm Warning': '#ffe4c4',
  'Blowing Dust Advisory': '#bdb76b',
  'High Surf Warning': '#228b22',
  'High Surf Advisory': '#ba55d3',
  'Beach Hazards Statement': '#40e0d0',
  'Rip Current Statement': '#40e0d0',
  'Coastal Flood Warning': '#228b22',
  'Coastal Flood Advisory': '#7cfc00',
  'Small Craft Advisory': '#d8bfd8',
  'Gale Warning': '#dda0dd',
  'Storm Warning': '#9400d3',
  'Hurricane Warning': '#dc143c',
  'Hurricane Watch': '#ff00ff',
  'Tropical Storm Warning': '#b22222',
  'Tropical Storm Watch': '#f08080',
  'Special Weather Statement': '#ffe4b5',
};

export const alertColor = (type) => COLORS[type] ?? '#9aa3ad';
/**
 * The page color for an alert card: red for warnings (the hazard is here or
 * imminent), amber for watches, advisories and statements. Maps keep the
 * official NWS colors above.
 */
export const alertTone = (type = '') => (/Warning|Emergency/.test(type) ? 'var(--danger)' : 'var(--amber)');
export const alertRank = (type = '') => (/Warning/.test(type) ? 3 : /Watch/.test(type) ? 2 : /Advisory/.test(type) ? 1 : 0);
