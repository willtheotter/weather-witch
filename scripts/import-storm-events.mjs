#!/usr/bin/env node
// Imports NOAA Storm Events into the weather_storm_events table (one row per
// storm episode) for the Past page's Disaster history and Major events.
//
// Usage (from the weather-witch folder):
//   node scripts/import-storm-events.mjs --from 2020 --to 2025
//   node scripts/import-storm-events.mjs --from 2020 --to 2025 --dry-run   (preview, writes nothing)
//   node scripts/import-storm-events.mjs --from 2020 --to 2025 --all       (every episode, not just significant ones)
//
// Options:
//   --from YEAR / --to YEAR   years to import (NOAA has 1950 on; all event types from 1996)
//   --all                     include every episode (default: deaths, injuries, damage, or a major type)
//   --dry-run                 build the SQL file and print counts, but don't touch the database
//   --max-rows N              refuse to write more than N episodes in one run (default 30000)
//   --force                   write even if over --max-rows
//   --local                   write to the local development database instead of the live one
//   --zones URL               NWS zone-county correlation file (default: the current bp*.dbx)
//
// Cloudflare D1's free plan allows 100,000 rows written per day (index updates
// count too), so import a few years per run. Re-running a year is safe: episodes
// are replaced, not duplicated.

import { gunzipSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const BASE = 'https://www.ncei.noaa.gov/pub/data/swdi/stormevents/csvfiles/';
const ZONE_FILES = [
  'https://www.weather.gov/source/gis/Shapefiles/County/bp03mr26.dbx',
  'https://www.weather.gov/source/gis/Shapefiles/County/bp18mr25.dbx',
];
const DB_NAME = 'lightmeup-db';
const ROWS_PER_INSERT = 80;
const UA = { 'User-Agent': 'WeatherWitch storm-events importer (weatherwitch.app)' };

const STATES = {
  ALABAMA: 'AL', ALASKA: 'AK', ARIZONA: 'AZ', ARKANSAS: 'AR', CALIFORNIA: 'CA', COLORADO: 'CO', CONNECTICUT: 'CT', DELAWARE: 'DE',
  'DISTRICT OF COLUMBIA': 'DC', FLORIDA: 'FL', GEORGIA: 'GA', HAWAII: 'HI', IDAHO: 'ID', ILLINOIS: 'IL', INDIANA: 'IN', IOWA: 'IA',
  KANSAS: 'KS', KENTUCKY: 'KY', LOUISIANA: 'LA', MAINE: 'ME', MARYLAND: 'MD', MASSACHUSETTS: 'MA', MICHIGAN: 'MI', MINNESOTA: 'MN',
  MISSISSIPPI: 'MS', MISSOURI: 'MO', MONTANA: 'MT', NEBRASKA: 'NE', NEVADA: 'NV', 'NEW HAMPSHIRE': 'NH', 'NEW JERSEY': 'NJ',
  'NEW MEXICO': 'NM', 'NEW YORK': 'NY', 'NORTH CAROLINA': 'NC', 'NORTH DAKOTA': 'ND', OHIO: 'OH', OKLAHOMA: 'OK', OREGON: 'OR',
  PENNSYLVANIA: 'PA', 'RHODE ISLAND': 'RI', 'SOUTH CAROLINA': 'SC', 'SOUTH DAKOTA': 'SD', TENNESSEE: 'TN', TEXAS: 'TX', UTAH: 'UT',
  VERMONT: 'VT', VIRGINIA: 'VA', WASHINGTON: 'WA', 'WEST VIRGINIA': 'WV', WISCONSIN: 'WI', WYOMING: 'WY', 'PUERTO RICO': 'PR',
  'VIRGIN ISLANDS': 'VI', GUAM: 'GU', 'AMERICAN SAMOA': 'AS',
};

// Which type names the title, most serious first.
const TYPE_ORDER = [
  'Hurricane (Typhoon)', 'Hurricane', 'Tropical Storm', 'Storm Surge/Tide', 'Tornado', 'Tsunami', 'Flash Flood', 'Debris Flow', 'Flood',
  'Coastal Flood', 'Wildfire', 'Excessive Heat', 'Heat', 'Blizzard', 'Ice Storm', 'Winter Storm', 'Extreme Cold/Wind Chill',
  'Cold/Wind Chill', 'Heavy Snow', 'Lake-Effect Snow', 'Drought', 'High Wind', 'Thunderstorm Wind', 'Hail', 'Lightning', 'Dust Storm',
];
const MAJOR = /tornado|hurricane|typhoon|tropical storm|storm surge|excessive heat|blizzard|ice storm|tsunami/i;

// ---------- Small helpers (exported for tests) ----------

/** Parses CSV text with quoted fields, doubled quotes and line breaks inside quotes. */
export function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 1;
        } else quoted = false;
      } else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i += 1;
      row.push(field);
      if (row.length > 1 || row[0] !== '') rows.push(row);
      row = [];
      field = '';
    } else field += ch;
  }
  if (field !== '' || row.length) {
    row.push(field);
    rows.push(row);
  }
  if (!rows.length) return [];
  const header = rows[0].map((h) => h.trim().toUpperCase());
  return rows.slice(1).map((r) => Object.fromEntries(header.map((h, k) => [h, r[k] ?? ''])));
}

/** "10.00K" → 10000, "2.5M" → 2500000, "1B" → 1e9, "" → 0. */
export function parseDamage(text) {
  const m = /^\s*([\d.]+)\s*([KMB]?)\s*$/i.exec(String(text ?? ''));
  if (!m) return 0;
  const scale = { '': 1, K: 1e3, M: 1e6, B: 1e9 }[m[2].toUpperCase()];
  return Math.round(Number(m[1]) * scale) || 0;
}

const titleCase = (s) => String(s ?? '').toLowerCase().replace(/\b([a-z])/g, (c) => c.toUpperCase()).replace(/\bOf\b/g, 'of').trim();
const num = (v) => {
  const n = Number(v);
  return Number.isFinite(n) && v !== '' ? n : null;
};
const dateOf = (yearmonth, day) => {
  const ym = String(yearmonth);
  return ym.length === 6 && day ? `${ym.slice(0, 4)}-${ym.slice(4, 6)}-${String(day).padStart(2, '0')}` : null;
};

/** Zone centroids by "CA041" and county centroids (average of their zones) by FIPS "06037". */
export function parseZoneFile(text) {
  const zones = new Map();
  const counties = new Map();
  for (const line of text.split(/\r?\n/)) {
    const f = line.split('|');
    if (f.length < 11) continue;
    const lat = Number(f[9]);
    const lon = Number(f[10]);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
    const zone = f[4]?.trim();
    const fips = f[6]?.trim();
    if (zone && !zones.has(zone)) zones.set(zone, [lat, lon]);
    if (fips) {
      const c = counties.get(fips) ?? { lat: 0, lon: 0, n: 0 };
      c.lat += lat;
      c.lon += lon;
      c.n += 1;
      counties.set(fips, c);
    }
  }
  return { zones, counties: new Map([...counties].map(([k, c]) => [k, [c.lat / c.n, c.lon / c.n]])) };
}

/** Where a single event happened: its own coordinates, else its county or zone's center. */
function locate(e, places) {
  const lat = num(e.BEGIN_LAT) ?? num(e.END_LAT);
  const lon = num(e.BEGIN_LON) ?? num(e.END_LON);
  if (lat !== null && lon !== null && Math.abs(lat) <= 90 && Math.abs(lon) <= 180 && !(lat === 0 && lon === 0)) return { lat, lon, exact: true };
  if (!places) return null;
  const type = String(e.CZ_TYPE).trim().toUpperCase();
  if (type === 'C') {
    const key = `${String(e.STATE_FIPS).padStart(2, '0')}${String(e.CZ_FIPS).padStart(3, '0')}`;
    const p = places.counties.get(key);
    if (p) return { lat: p[0], lon: p[1], exact: false };
  }
  if (type === 'Z') {
    const abbr = STATES[String(e.STATE).trim().toUpperCase()];
    const p = abbr && places.zones.get(`${abbr}${String(e.CZ_FIPS).padStart(3, '0')}`);
    if (p) return { lat: p[0], lon: p[1], exact: false };
  }
  return null;
}

/** Groups event rows into storm episodes, one row each for the table. */
export function buildEpisodes(events, places, { all = false } = {}) {
  const groups = new Map();
  for (const e of events) {
    const id = num(e.EPISODE_ID);
    if (id === null) continue;
    if (!groups.has(id)) groups.set(id, []);
    groups.get(id).push(e);
  }
  const out = [];
  for (const [id, list] of groups) {
    const types = [...new Set(list.map((e) => e.EVENT_TYPE.trim()).filter(Boolean))];
    types.sort((a, b) => (TYPE_ORDER.indexOf(a) + 1 || 999) - (TYPE_ORDER.indexOf(b) + 1 || 999));
    const deaths = list.reduce((s, e) => s + (num(e.DEATHS_DIRECT) ?? 0) + (num(e.DEATHS_INDIRECT) ?? 0), 0);
    const injuries = list.reduce((s, e) => s + (num(e.INJURIES_DIRECT) ?? 0) + (num(e.INJURIES_INDIRECT) ?? 0), 0);
    const damage = list.reduce((s, e) => s + parseDamage(e.DAMAGE_PROPERTY) + parseDamage(e.DAMAGE_CROPS), 0);
    if (!all && !deaths && !injuries && !damage && !types.some((t) => MAJOR.test(t))) continue;

    const begins = list.map((e) => dateOf(e.BEGIN_YEARMONTH, e.BEGIN_DAY)).filter(Boolean).sort();
    const ends = list.map((e) => dateOf(e.END_YEARMONTH, e.END_DAY)).filter(Boolean).sort();
    if (!begins.length) continue;

    // Prefer exact coordinates; fall back to county and zone centers.
    const spots = list.map((e) => locate(e, places)).filter(Boolean);
    const exact = spots.filter((s) => s.exact);
    const use = exact.length ? exact : spots;
    const lat = use.length ? use.reduce((s, p) => s + p.lat, 0) / use.length : null;
    const lon = use.length ? use.reduce((s, p) => s + p.lon, 0) / use.length : null;

    const pointNames = list.map((e) => e.BEGIN_LOCATION?.trim()).filter(Boolean);
    const areaNames = list.map((e) => e.CZ_NAME?.trim()).filter(Boolean);
    const common = (names) => {
      const counts = new Map();
      for (const n of names) counts.set(n, (counts.get(n) ?? 0) + 1);
      return [...counts].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
    };
    const point = common(pointNames);
    const area = common(areaNames);
    const state = titleCase(list[0].STATE);
    const main = types[0] ?? 'Storm';
    const where = point ? `near ${titleCase(point)}` : area ? `in ${titleCase(area)}` : '';
    const title = [main, where].filter(Boolean).join(' ') + (state ? `, ${state}` : '');
    const narrative = (list.find((e) => e.EPISODE_NARRATIVE?.trim())?.EPISODE_NARRATIVE ?? '').trim().replace(/\s+/g, ' ');

    out.push({
      episode_id: id,
      begin_date: begins[0],
      end_date: ends[ends.length - 1] ?? begins[0],
      begin_md: begins[0].slice(5),
      end_md: (ends[ends.length - 1] ?? begins[0]).slice(5),
      state,
      location_name: point ? titleCase(point) : area ? titleCase(area) : null,
      event_types: types.join(', '),
      title,
      deaths,
      injuries,
      damage_usd: damage,
      impact: deaths * 1e7 + injuries * 1e5 + damage,
      latitude: lat === null ? null : Number(lat.toFixed(4)),
      longitude: lon === null ? null : Number(lon.toFixed(4)),
      narrative: narrative.length > 600 ? `${narrative.slice(0, 597)}…` : narrative || null,
    });
  }
  return out;
}

const COLUMNS = ['episode_id', 'begin_date', 'end_date', 'begin_md', 'end_md', 'state', 'location_name', 'event_types', 'title', 'deaths', 'injuries', 'damage_usd', 'impact', 'latitude', 'longitude', 'narrative'];
const sqlValue = (v) => (v === null || v === undefined ? 'NULL' : typeof v === 'number' ? String(v) : `'${String(v).replace(/'/g, "''")}'`);

/** INSERT OR REPLACE statements, a few dozen rows each. */
export function toSql(episodes) {
  const lines = [];
  for (let i = 0; i < episodes.length; i += ROWS_PER_INSERT) {
    const values = episodes.slice(i, i + ROWS_PER_INSERT).map((e) => `(${COLUMNS.map((c) => sqlValue(e[c])).join(',')})`);
    lines.push(`INSERT OR REPLACE INTO weather_storm_events (${COLUMNS.join(',')}) VALUES\n${values.join(',\n')};`);
  }
  return lines.join('\n');
}

// ---------- Running it ----------

function args() {
  const a = process.argv.slice(2);
  const get = (name, fallback) => {
    const i = a.indexOf(`--${name}`);
    return i >= 0 && a[i + 1] && !a[i + 1].startsWith('--') ? a[i + 1] : fallback;
  };
  const has = (name) => a.includes(`--${name}`);
  const thisYear = new Date().getFullYear();
  return {
    from: Number(get('from', thisYear - 5)),
    to: Number(get('to', thisYear)),
    all: has('all'),
    dryRun: has('dry-run'),
    force: has('force'),
    local: has('local'),
    maxRows: Number(get('max-rows', 30000)),
    zones: get('zones', null),
  };
}

async function fetchText(url) {
  const res = await fetch(url, { headers: UA });
  if (!res.ok) throw new Error(`${url} answered ${res.status}`);
  return res.text();
}

async function loadPlaces(override) {
  for (const url of override ? [override] : ZONE_FILES) {
    try {
      const places = parseZoneFile(await fetchText(url));
      if (places.zones.size) {
        console.log(`  Zone and county centers: ${places.zones.size.toLocaleString()} zones from ${url.split('/').pop()}`);
        return places;
      }
    } catch {
      // try the next file
    }
  }
  console.log('  Zone and county centers: unavailable, so only events with exact coordinates will be placed.');
  console.log('  (Find the current file at https://www.weather.gov/gis/ZoneCounty and pass --zones URL.)');
  return null;
}

async function main() {
  const opt = args();
  if (!(opt.from >= 1950 && opt.to >= opt.from && opt.to <= new Date().getFullYear())) {
    console.error('Choose years with --from and --to, between 1950 and this year.');
    process.exit(1);
  }
  console.log(`Importing NOAA Storm Events ${opt.from}–${opt.to}${opt.all ? ' (every episode)' : ' (significant episodes)'}…`);

  const listing = await fetchText(BASE);
  const files = new Map();
  for (const m of listing.matchAll(/StormEvents_details-ftp_v1\.0_d(\d{4})_c(\d{8})\.csv\.gz/g)) {
    const [name, year, created] = m;
    if (!files.has(year) || files.get(year).created < created) files.set(year, { name, created });
  }
  const places = await loadPlaces(opt.zones);

  const episodes = [];
  for (let year = opt.from; year <= opt.to; year++) {
    const file = files.get(String(year));
    if (!file) {
      console.log(`  ${year}: no file yet, skipped`);
      continue;
    }
    const res = await fetch(BASE + file.name, { headers: UA });
    if (!res.ok) throw new Error(`${file.name} answered ${res.status}`);
    const events = parseCsv(gunzipSync(Buffer.from(await res.arrayBuffer())).toString('utf8'));
    const built = buildEpisodes(events, places, { all: opt.all });
    const placed = built.filter((e) => e.latitude !== null).length;
    console.log(`  ${year}: ${events.length.toLocaleString()} reports → ${built.length.toLocaleString()} episodes (${Math.round((placed / Math.max(built.length, 1)) * 100)}% placed on the map)`);
    episodes.push(...built);
  }

  const here = dirname(fileURLToPath(import.meta.url));
  const outDir = resolve(here, '..', '.storm-events');
  mkdirSync(outDir, { recursive: true });
  const file = join(outDir, `storm-events-${opt.from}-${opt.to}.sql`);
  writeFileSync(file, toSql(episodes));
  console.log(`\n${episodes.length.toLocaleString()} episodes written to ${file}`);

  if (opt.dryRun) {
    console.log('Dry run: nothing sent to the database.');
    return;
  }
  if (episodes.length > opt.maxRows && !opt.force) {
    const years = opt.to - opt.from + 1;
    const perYear = Math.ceil(episodes.length / years);
    const fit = Math.max(1, Math.floor(opt.maxRows / perYear));
    console.log(`\nThat's more than ${opt.maxRows.toLocaleString()} episodes for one run (about ${perYear.toLocaleString()} a year).`);
    console.log(`To stay inside D1's free daily write limit, import about ${fit} year${fit === 1 ? '' : 's'} per day, e.g.:`);
    console.log(`  node scripts/import-storm-events.mjs --from ${opt.to - fit + 1} --to ${opt.to}`);
    console.log('Or add --force if your plan allows more writes.');
    process.exit(2);
  }

  console.log(`\nSending to ${opt.local ? 'the local' : 'the live'} ${DB_NAME} database (answer "yes" when Wrangler asks)…`);
  const result = spawnSync('npx', ['wrangler', 'd1', 'execute', DB_NAME, opt.local ? '--local' : '--remote', `--file=${file}`], {
    cwd: resolve(here, '..', 'worker'),
    stdio: 'inherit',
  });
  process.exit(result.status ?? 1);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch((err) => {
    console.error(`\nImport failed: ${err.message}`);
    process.exit(1);
  });
}
