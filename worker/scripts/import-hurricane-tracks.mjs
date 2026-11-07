#!/usr/bin/env node
// Imports tropical cyclone tracks from NOAA's IBTrACS archive into D1.
//
//   node scripts/import-hurricane-tracks.mjs NA EP --since 1950
//   npx wrangler d1 execute lightmeup-db --remote --file=storm-tracks-NA-1.sql   (each file written)
//
// Basins: NA (North Atlantic), EP (East Pacific), WP, NI, SI, SP, SA.
// Keeps storms that reached tropical-storm strength (34 kt), simplified to
// 6-hourly points. Set IBTRACS_VERSION if NOAA publishes a newer release.
// Needs Node 18+.

import { writeFileSync } from 'node:fs';

const VERSION = process.env.IBTRACS_VERSION ?? 'v04r01';
const BASE = `https://www.ncei.noaa.gov/data/international-best-track-archive-for-climate-stewardship-ibtracs/${VERSION}/access/csv/`;
const MIN_WIND_KT = 34;
const PER_FILE = 400;

const args = process.argv.slice(2);
const sinceIndex = args.indexOf('--since');
const since = sinceIndex >= 0 ? Number(args[sinceIndex + 1]) : 1950;
const basins = args.filter((a, i) => /^[A-Z]{2}$/.test(a) && i !== sinceIndex + 1);
if (!basins.length) {
  console.error('Usage: node scripts/import-hurricane-tracks.mjs NA EP [--since 1950]');
  process.exit(1);
}

const sql = (v) => (v === null || v === undefined || Number.isNaN(v) ? 'NULL' : typeof v === 'number' ? String(v) : `'${String(v).replace(/'/g, "''")}'`);
const num = (v) => {
  const n = Number(String(v ?? '').trim());
  return v === undefined || String(v).trim() === '' || !Number.isFinite(n) ? null : n;
};

export function parseIbtracs(text) {
  const lines = text.split('\n');
  const header = lines[0].split(',').map((h) => h.trim());
  const col = Object.fromEntries(header.map((h, i) => [h, i]));
  const storms = new Map();
  // Line 1 holds units; data starts on line 2.
  for (let k = 2; k < lines.length; k++) {
    const line = lines[k];
    if (!line.trim()) continue;
    const f = line.split(',');
    const sid = f[col.SID]?.trim();
    const season = num(f[col.SEASON]);
    if (!sid || season === null || season < since) continue;
    const time = f[col.ISO_TIME]?.trim() ?? '';
    const hour = time.slice(11, 16);
    const lat = num(f[col.LAT]);
    const lon = num(f[col.LON]);
    const wind = num(f[col.USA_WIND]) ?? num(f[col.WMO_WIND]);
    const pres = num(f[col.USA_PRES]) ?? num(f[col.WMO_PRES]);
    const s = storms.get(sid) ?? { sid, name: f[col.NAME]?.trim(), season, basin: f[col.BASIN]?.trim(), maxWind: 0, minPres: null, points: [] };
    if (wind !== null) s.maxWind = Math.max(s.maxWind, wind);
    if (pres !== null) s.minPres = s.minPres === null ? pres : Math.min(s.minPres, pres);
    if (lat !== null && lon !== null && ['00:00', '06:00', '12:00', '18:00'].includes(hour)) {
      s.points.push([Math.round(lat * 100) / 100, Math.round(lon * 100) / 100, wind ?? 0]);
    }
    storms.set(sid, s);
  }
  return [...storms.values()].filter((s) => s.maxWind >= MIN_WIND_KT && s.points.length >= 2);
}

function toSql(s) {
  const lats = s.points.map((p) => p[0]);
  const lons = s.points.map((p) => p[1]);
  return `INSERT OR REPLACE INTO weather_storm_tracks (sid, name, season, basin, max_wind_kt, min_pressure, min_lat, max_lat, min_lon, max_lon, track) VALUES (${[
    s.sid, s.name, s.season, s.basin, s.maxWind, s.minPres,
    Math.min(...lats), Math.max(...lats), Math.min(...lons), Math.max(...lons),
    JSON.stringify(s.points),
  ].map(sql).join(', ')});`;
}

for (const basin of basins) {
  const url = `${BASE}ibtracs.${basin}.list.${VERSION}.csv`;
  process.stderr.write(`${basin}: downloading ${url}\n`);
  const res = await fetch(url);
  if (!res.ok) {
    console.error(`${basin}: download failed (${res.status}). Check the IBTrACS version at ${BASE}`);
    continue;
  }
  const storms = parseIbtracs(await res.text());
  for (let i = 0; i < storms.length; i += PER_FILE) {
    const file = `storm-tracks-${basin}-${i / PER_FILE + 1}.sql`;
    writeFileSync(file, `${storms.slice(i, i + PER_FILE).map(toSql).join('\n')}\n`);
    process.stderr.write(`${basin}: wrote ${file}\n`);
  }
  process.stderr.write(`${basin}: ${storms.length} storms since ${since}\n`);
}
