#!/usr/bin/env node
// Imports NOAA Storm Events into D1 as one row per storm episode.
//
//   node scripts/import-storm-events.mjs 2015 2025
//   npx wrangler d1 execute lightmeup-db --remote --file=storm-events-2015.sql   (one per year)
//
// Downloads each year's "details" file from NOAA, groups reports by episode,
// keeps significant ones (deaths, injuries or $1M+ damage) and writes SQL.
// Needs Node 18+.

import { gunzipSync } from 'node:zlib';
import { writeFileSync } from 'node:fs';

const BASE = 'https://www.ncei.noaa.gov/pub/data/swdi/stormevents/csvfiles/';
const MIN_DAMAGE = 1_000_000;
const MIN_INJURIES = 5;

const [fromArg, toArg] = process.argv.slice(2);
const from = Number(fromArg);
const to = Number(toArg ?? fromArg);
if (!from || !to || from > to) {
  console.error('Usage: node scripts/import-storm-events.mjs <fromYear> [toYear]');
  process.exit(1);
}

/** RFC 4180 CSV parser (handles quoted commas, quotes and newlines). */
export function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        field += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else field += ch;
  }
  if (field || row.length) {
    row.push(field);
    rows.push(row);
  }
  const [header, ...data] = rows;
  return data.filter((r) => r.length === header.length).map((r) => Object.fromEntries(header.map((h, i) => [h, r[i]])));
}

/** "10.00K" -> 10000, "1.5M" -> 1500000 */
export function parseDamage(value) {
  if (!value) return 0;
  const match = /^([\d.]+)\s*([KMB])?$/i.exec(value.trim());
  if (!match) return 0;
  const scale = { K: 1e3, M: 1e6, B: 1e9 }[match[2]?.toUpperCase()] ?? 1;
  return Number(match[1]) * scale;
}

const titleCase = (s) => s.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
const sql = (v) => (v === null || v === undefined || v === '' ? 'NULL' : typeof v === 'number' ? String(v) : `'${String(v).replace(/'/g, "''")}'`);
const dateOf = (yearMonth, day) => `${yearMonth.slice(0, 4)}-${yearMonth.slice(4, 6)}-${String(day).padStart(2, '0')}`;

async function fileForYear(year) {
  const listing = await (await fetch(BASE)).text();
  const names = [...listing.matchAll(new RegExp(`StormEvents_details-ftp_v1\\.0_d${year}_c\\d+\\.csv\\.gz`, 'g'))].map((m) => m[0]);
  if (!names.length) throw new Error(`No NOAA file found for ${year}`);
  return names.sort().at(-1);
}

function episodesFrom(rows) {
  const episodes = new Map();
  for (const r of rows) {
    const id = Number(r.EPISODE_ID);
    if (!id) continue;
    const begin = dateOf(r.BEGIN_YEARMONTH, r.BEGIN_DAY);
    const end = dateOf(r.END_YEARMONTH, r.END_DAY);
    const e = episodes.get(id) ?? {
      id,
      begin,
      end,
      state: r.STATE,
      places: new Map(),
      types: new Set(),
      deaths: 0,
      injuries: 0,
      damage: 0,
      lat: null,
      lon: null,
      narrative: r.EPISODE_NARRATIVE,
    };
    if (begin < e.begin) e.begin = begin;
    if (end > e.end) e.end = end;
    e.types.add(r.EVENT_TYPE);
    e.deaths += Number(r.DEATHS_DIRECT || 0) + Number(r.DEATHS_INDIRECT || 0);
    e.injuries += Number(r.INJURIES_DIRECT || 0) + Number(r.INJURIES_INDIRECT || 0);
    e.damage += parseDamage(r.DAMAGE_PROPERTY) + parseDamage(r.DAMAGE_CROPS);
    if (r.CZ_NAME) e.places.set(r.CZ_NAME, (e.places.get(r.CZ_NAME) ?? 0) + 1);
    if (e.lat === null && r.BEGIN_LAT && r.BEGIN_LON) {
      e.lat = Number(r.BEGIN_LAT);
      e.lon = Number(r.BEGIN_LON);
    }
    if (!e.narrative && r.EPISODE_NARRATIVE) e.narrative = r.EPISODE_NARRATIVE;
    episodes.set(id, e);
  }
  return [...episodes.values()];
}

// Zone/county episodes (heat, wind, fire weather) often lack coordinates;
// fall back to the state's rough center so they still show up nearby.
const STATE_CENTERS = {
  ALABAMA: [32.8, -86.8], ALASKA: [64.2, -152.5], ARIZONA: [34.3, -111.7], ARKANSAS: [34.9, -92.4],
  CALIFORNIA: [36.8, -119.4], COLORADO: [39.0, -105.5], CONNECTICUT: [41.6, -72.7], DELAWARE: [39.0, -75.5],
  'DISTRICT OF COLUMBIA': [38.9, -77.0], FLORIDA: [28.6, -82.4], GEORGIA: [32.7, -83.4], HAWAII: [20.8, -156.3],
  IDAHO: [44.4, -114.6], ILLINOIS: [40.0, -89.2], INDIANA: [39.9, -86.3], IOWA: [42.1, -93.5],
  KANSAS: [38.5, -98.4], KENTUCKY: [37.5, -85.3], LOUISIANA: [31.1, -92.0], MAINE: [45.4, -69.2],
  MARYLAND: [39.0, -76.8], MASSACHUSETTS: [42.3, -71.8], MICHIGAN: [44.3, -85.4], MINNESOTA: [46.3, -94.3],
  MISSISSIPPI: [32.7, -89.7], MISSOURI: [38.4, -92.5], MONTANA: [47.0, -109.6], NEBRASKA: [41.5, -99.8],
  NEVADA: [39.3, -116.6], 'NEW HAMPSHIRE': [43.7, -71.6], 'NEW JERSEY': [40.2, -74.7], 'NEW MEXICO': [34.4, -106.1],
  'NEW YORK': [42.9, -75.5], 'NORTH CAROLINA': [35.6, -79.4], 'NORTH DAKOTA': [47.5, -100.5], OHIO: [40.3, -82.8],
  OKLAHOMA: [35.6, -97.5], OREGON: [43.9, -120.6], PENNSYLVANIA: [40.9, -77.8], 'RHODE ISLAND': [41.7, -71.5],
  'SOUTH CAROLINA': [33.9, -80.9], 'SOUTH DAKOTA': [44.4, -100.2], TENNESSEE: [35.9, -86.4], TEXAS: [31.5, -99.3],
  UTAH: [39.3, -111.7], VERMONT: [44.1, -72.7], VIRGINIA: [37.5, -78.9], WASHINGTON: [47.4, -120.5],
  'WEST VIRGINIA': [38.6, -80.6], WISCONSIN: [44.6, -89.9], WYOMING: [43.0, -107.6], 'PUERTO RICO': [18.2, -66.5],
};

function toSql(episodes) {
  const lines = [];
  for (const e of episodes) {
    if (!(e.deaths > 0 || e.injuries >= MIN_INJURIES || e.damage >= MIN_DAMAGE)) continue;
    const [lat, lon] = e.lat !== null ? [e.lat, e.lon] : STATE_CENTERS[e.state] ?? [null, null];
    if (lat === null) continue;
    const types = [...e.types].sort();
    const topPlace = [...e.places.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
    const location = topPlace ? `${titleCase(topPlace)}, ${titleCase(e.state)}` : titleCase(e.state);
    const title = `${types.slice(0, 2).join(' and ')}${types.length > 2 ? ' and more' : ''} in ${titleCase(e.state)}`;
    const impact = e.deaths * 1e8 + e.injuries * 1e6 + e.damage;
    const narrative = (e.narrative ?? '').replace(/\s+/g, ' ').trim().slice(0, 700);
    lines.push(
      `INSERT OR REPLACE INTO weather_storm_events (episode_id, begin_date, end_date, begin_md, end_md, state, location_name, event_types, title, deaths, injuries, damage_usd, impact, latitude, longitude, narrative) VALUES (${[
        e.id, e.begin, e.end, e.begin.slice(5), e.end.slice(5), titleCase(e.state), location, types.join(', '), title,
        e.deaths, e.injuries, Math.round(e.damage), impact, lat, lon, narrative,
      ].map(sql).join(', ')});`
    );
  }
  return lines;
}

for (let year = from; year <= to; year++) {
  const name = await fileForYear(year);
  process.stderr.write(`${year}: downloading ${name}\n`);
  const gz = Buffer.from(await (await fetch(BASE + name)).arrayBuffer());
  const rows = parseCsv(gunzipSync(gz).toString('utf8'));
  const lines = toSql(episodesFrom(rows));
  const out = `storm-events-${year}.sql`;
  writeFileSync(out, `${lines.join('\n')}\n`);
  process.stderr.write(`${year}: ${rows.length} reports -> ${lines.length} significant episodes in ${out}\n`);
}
