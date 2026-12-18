// County drought timeline (US Drought Monitor) and nearby hurricane tracks.
import { cachedJSON, cacheKey, httpError, json, numberParam } from './http.js';

const toNum = (v) => (v === null || v === undefined || v === '' ? 0 : Number(v));

function usdmDate(raw) {
  const s = String(raw ?? '');
  if (/^\d{8}$/.test(s)) return `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}`;
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? null : d.toISOString().slice(0, 10);
}

/**
 * One week of USDM county statistics. statisticsType=1 is cumulative: d1 means
 * "D1 or worse". The feed's keys have been D1 and d1 over the years; read both.
 */
export function usdmWeek(r) {
  const pick = (k) => toNum(r[k.toUpperCase()] ?? r[k]);
  return { date: usdmDate(r.MapDate ?? r.mapDate ?? r.ValidStart ?? r.validStart), d1: pick('d1'), d2: pick('d2'), d3: pick('d3'), d4: pick('d4') };
}

/** "Denver County, CO". The Census name already carries its suffix (County, Parish, Borough…). */
export const countyLabel = (county) => {
  const name = String(county.county_name ?? '').trim();
  return `${/\b(County|Parish|Borough|Census Area|Municipality|city|City)$/.test(name) ? name : `${name} County`}, ${county.state_code}`;
};

const DAY = 86400;

export const censusCountyURL = (lat, lon) =>
  `https://geocoding.geo.census.gov/geocoder/geographies/coordinates?x=${lon}&y=${lat}&benchmark=Public_AR_Current&vintage=Current_Current&layers=States,Counties&format=json`;

/** The county from a Census geocoder answer, or null outside US counties (the ocean, other countries). */
export function censusCounty(answer) {
  const g = answer?.result?.geographies ?? {};
  const county = g.Counties?.[0];
  const state = g.States?.[0];
  if (!county?.GEOID || !state?.STUSAB) return null;
  return { county_fips: county.GEOID, county_name: county.NAME, state_code: state.STUSAB };
}
const USDM_COUNTY = 'https://usdmdataservices.unl.edu/api/CountyStatistics/GetDroughtSeverityStatisticsByAreaPercent';

/**
 * The years to ask USDM for, as separate requests: finished years in blocks
 * of six (they never change, so they cache for a month and are shared by every
 * place in the county), then this year alone, which changes weekly. Asked in
 * parallel, a cold county takes about as long as one block instead of 26 years.
 */
export function usdmSpans(today = new Date(), first = 2000, block = 6) {
  const year = today.getFullYear();
  const spans = [];
  for (let y = first; y < year; y += block) {
    spans.push({ start: `1/1/${y}`, end: `12/31/${Math.min(y + block - 1, year - 1)}`, ttl: 30 * DAY });
  }
  spans.push({ start: `1/1/${year}`, end: `${today.getMonth() + 1}/${today.getDate()}/${year}`, ttl: DAY });
  return spans;
}

export async function handleDroughtHistory(request, env, ctx) {
  const url = new URL(request.url);
  const lat = numberParam(url, 'lat', { min: -90, max: 90 }).toFixed(3);
  const lon = numberParam(url, 'lon', { min: -180, max: 180 }).toFixed(3);
  const key = cacheKey(request, `drought-history/v3/${lat},${lon}`);
  const hit = await caches.default.match(key);
  if (hit) return hit;

  // County boundaries don't move: the lookup caches for a month. (The
  // Census geocoder answers in about half a second; the FCC Area API we used
  // before took eight.)
  const area = await cachedJSON(request, ctx, censusCountyURL(lat, lon), 30 * DAY).catch(() => {
    throw httpError(502, 'County lookup is unavailable');
  });
  const county = censusCounty(area);
  if (!county) throw httpError(404, 'This place is not in a US county');

  const parts = await Promise.all(
    usdmSpans().map(({ start, end, ttl }) =>
      cachedJSON(request, ctx, `${USDM_COUNTY}?aoi=${county.county_fips}&startdate=${start}&enddate=${end}&statisticsType=1`, ttl, {
        headers: { Accept: 'application/json' },
      })
    )
  ).catch(() => {
    throw httpError(502, 'The Drought Monitor is unavailable');
  });
  const byDate = new Map();
  for (const rows of parts) {
    for (const w of (Array.isArray(rows) ? rows : []).map(usdmWeek)) if (w.date) byDate.set(w.date, w);
  }
  const weeks = [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));

  const response = json(
    { county: countyLabel(county), fips: county.county_fips, weeks },
    200,
    { 'Cache-Control': 'public, max-age=86400' }
  );
  ctx.waitUntil(caches.default.put(key, response.clone()));
  return response;
}

const CATEGORY_LABELS = ['Tropical storm', 'Category 1', 'Category 2', 'Category 3', 'Category 4', 'Category 5'];
export function categoryFor(kt) {
  if (kt >= 137) return 5;
  if (kt >= 113) return 4;
  if (kt >= 96) return 3;
  if (kt >= 83) return 2;
  if (kt >= 64) return 1;
  return 0;
}

export function haversineKm(lat1, lon1, lat2, lon2) {
  const r = Math.PI / 180;
  const a = Math.sin(((lat2 - lat1) * r) / 2) ** 2 + Math.cos(lat1 * r) * Math.cos(lat2 * r) * Math.sin(((lon2 - lon1) * r) / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(a));
}

export async function handleTracksNear(request, env) {
  const url = new URL(request.url);
  const lat = numberParam(url, 'lat', { min: -90, max: 90 });
  const lon = numberParam(url, 'lon', { min: -180, max: 180 });
  const radiusKm = numberParam(url, 'radiusKm', { min: 25, max: 800, fallback: 300 });
  const limit = numberParam(url, 'limit', { min: 1, max: 100, fallback: 40 });
  const dLat = radiusKm / 111;
  const dLon = radiusKm / (111 * Math.max(Math.cos((lat * Math.PI) / 180), 0.2));

  const { results } = await env.DB.prepare(
    `SELECT sid, name, season, basin, max_wind_kt, min_pressure, track FROM weather_storm_tracks
      WHERE max_lat >= ? AND min_lat <= ? AND max_lon >= ? AND min_lon <= ?
      LIMIT 2000`
  )
    .bind(lat - dLat, lat + dLat, lon - dLon, lon + dLon)
    .all();

  const storms = (results ?? [])
    .map((row) => {
      const track = JSON.parse(row.track);
      const closestKm = Math.min(...track.map(([a, b]) => haversineKm(lat, lon, a, b)));
      const category = categoryFor(row.max_wind_kt ?? 0);
      return {
        id: row.sid,
        name: row.name && row.name !== 'NOT_NAMED' ? row.name.charAt(0) + row.name.slice(1).toLowerCase() : 'Unnamed storm',
        season: row.season,
        basin: row.basin,
        maxWindKt: row.max_wind_kt,
        category,
        categoryLabel: CATEGORY_LABELS[category],
        closestKm,
        track,
      };
    })
    .filter((s) => s.closestKm <= radiusKm)
    .sort((a, b) => b.category - a.category || a.closestKm - b.closestKm)
    .slice(0, limit);

  return json({ storms }, 200, { 'Cache-Control': 'public, max-age=86400' });
}
