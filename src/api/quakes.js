import { getJSON } from './http.js';

const FEED = 'https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary';
const TTL = { ttl: 5 * 60 * 1000 };

/** Worldwide M2.5+ for the past week, plus every quake in the past day. Oldest first. */
export async function getQuakes() {
  const [week, day] = await Promise.all([getJSON(`${FEED}/2.5_week.geojson`, {}, TTL), getJSON(`${FEED}/all_day.geojson`, {}, TTL)]);
  const byId = new Map();
  for (const f of [...(week.features ?? []), ...(day.features ?? [])]) byId.set(f.id, f);
  return [...byId.values()]
    .map((f) => {
      const p = f.properties ?? {};
      const [lon, lat, depthKm] = f.geometry?.coordinates ?? [];
      return { id: f.id, mag: p.mag, place: p.place, time: p.time, url: p.url, tsunami: p.tsunami === 1, depthKm, latitude: lat, longitude: lon };
    })
    .filter((q) => Number.isFinite(q.mag) && Number.isFinite(q.latitude))
    .sort((a, b) => a.time - b.time);
}

export const QUAKE_AGES = [
  { maxHours: 1, label: 'Past hour', color: '#e0302b' },
  { maxHours: 24, label: 'Past day', color: '#f08a2b' },
  { maxHours: Infinity, label: 'Past week', color: '#e8cf45' },
];
export const quakeAge = (time) => QUAKE_AGES.find((a) => (Date.now() - time) / 3.6e6 <= a.maxHours);
export const quakeRadius = (mag) => Math.max(3, Math.min(26, 2.2 * 1.6 ** mag));

/** USGS event details: felt reports, intensity, PAGER alert level. */
export async function getQuakeDetail(id) {
  const data = await getJSON(`${FEED.replace('/summary', '/detail')}/${id}.geojson`, {}, TTL);
  const p = data.properties ?? {};
  return {
    title: p.title,
    magType: p.magType,
    felt: p.felt ?? 0,
    cdi: p.cdi ?? null, // strongest shaking people reported
    mmi: p.mmi ?? null, // strongest shaking instruments estimated
    alert: p.alert ?? null, // PAGER: green, yellow, orange, red
    tsunami: p.tsunami === 1,
    url: p.url,
  };
}

// Modified Mercalli intensity, as people would describe the shaking.
const INTENSITY = [
  [10, 'X+', 'Extreme'],
  [9, 'IX', 'Violent'],
  [8, 'VIII', 'Severe'],
  [7, 'VII', 'Very strong'],
  [6, 'VI', 'Strong'],
  [5, 'V', 'Moderate'],
  [4, 'IV', 'Light'],
  [2, 'II–III', 'Weak'],
  [0, 'I', 'Not felt'],
];
export function intensityLabel(value) {
  if (value === null || value === undefined) return null;
  const [, roman, words] = INTENSITY.find(([min]) => value >= min - 0.5);
  return `${roman} (${words.toLowerCase()})`;
}
