// County drought timeline (US Drought Monitor) and nearby hurricane tracks.
import { cacheKey, httpError, json, numberParam } from './http.js';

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

/** "Denver County, CO". The FCC name already carries its suffix (County, Parish, Borough…). */
export const countyLabel = (county) => {
  const name = String(county.county_name ?? '').trim();
  return `${/\b(County|Parish|Borough|Census Area|Municipality|city|City)$/.test(name) ? name : `${name} County`}, ${county.state_code}`;
};

export async function handleDroughtHistory(request, env, ctx) {
  const url = new URL(request.url);
  const lat = numberParam(url, 'lat', { min: -90, max: 90 }).toFixed(3);
  const lon = numberParam(url, 'lon', { min: -180, max: 180 }).toFixed(3);
  const key = cacheKey(request, `drought-history/v2/${lat},${lon}`);
  const hit = await caches.default.match(key);
  if (hit) return hit;

  const area = await fetch(`https://geo.fcc.gov/api/census/area?lat=${lat}&lon=${lon}&censusYear=2020&format=json`);
  if (!area.ok) throw httpError(502, 'County lookup is unavailable');
  const county = (await area.json())?.results?.[0];
  if (!county?.county_fips) throw httpError(404, 'This place is not in a US county');

  const end = new Date();
  const endDate = `${end.getMonth() + 1}/${end.getDate()}/${end.getFullYear()}`;
  const res = await fetch(
    `https://usdmdataservices.unl.edu/api/CountyStatistics/GetDroughtSeverityStatisticsByAreaPercent?aoi=${county.county_fips}&startdate=1/1/2000&enddate=${endDate}&statisticsType=1`,
    { headers: { Accept: 'application/json' } }
  );
  if (!res.ok) throw httpError(502, 'The Drought Monitor is unavailable');
  const rows = await res.json();
  const weeks = (Array.isArray(rows) ? rows : [])
    .map(usdmWeek)
    .filter((w) => w.date)
    .sort((a, b) => a.date.localeCompare(b.date));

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
