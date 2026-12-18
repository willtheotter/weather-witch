// GET /records?lat=&lon=
// Every day's high, low and precipitation since 1940 for a place, in °C and
// mm, shaped like an Open-Meteo daily response so the app reads either source
// the same way.
//
// United States: NOAA Regional Climate Centers' ACIS, from the best nearby
// station (a ThreadEx city record if one is close, otherwise the longest
// current record). Real station records, no key, one fast request.
//
// Elsewhere: the Open-Meteo archive (ERA5), stored in D1 per 0.25° cell and
// year. Open-Meteo counts a long request as many calls (about one per week
// of data), so a full 1940-to-today record costs ~4,500 of the free tier's
// 10,000 a day. To stay inside it:
//   - first visit fetches the newest 30 years only (~1,560 calls)
//   - the cron backfills one older decade at a time while budget allows
//   - after that only the newest days are fetched (~1 call)
//   - a daily budget caps what this route may spend
import { httpError, json } from './http.js';
import { USER_AGENT } from './nws.js';

const ACIS = 'https://data.rcc-acis.org';
export const START = '1940-01-01';
const ARCHIVE_LAG_DAYS = 6;
const FIRST_YEARS = 30;
const BACKFILL_YEARS = 10;
// Of 10,000 a day. The proxy adds every visitor's forecast spend to the same
// count (see proxy.js), so this stops records with 4,000 still left for them.
export const DAILY_BUDGET = 6000;
const DAY_MS = 86400000;

const iso = (d) => d.toISOString().slice(0, 10);
const addDays = (day, n) => iso(new Date(Date.parse(`${day}T00:00:00Z`) + n * DAY_MS));
const daysBetween = (a, b) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / DAY_MS) + 1;
const km = (lat1, lon1, lat2, lon2) => {
  const r = Math.PI / 180;
  const a = Math.sin(((lat2 - lat1) * r) / 2) ** 2 + Math.cos(lat1 * r) * Math.cos(lat2 * r) * Math.sin(((lon2 - lon1) * r) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(a));
};

/** Open-Meteo's weighting: one call per two weeks of data for one place, scaled up past 10 variables. Rounded up to be safe. */
export const omCost = (days, variables = 5) => Math.max(1, days / 7 - 1) * Math.max(1, variables / 10);

export function readPlace(url) {
  const lat = Number(url.searchParams.get('lat'));
  const lon = Number(url.searchParams.get('lon'));
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) {
    throw httpError(400, 'lat and lon are required');
  }
  return { lat, lon };
}

// ---------------------------------------------------------------- ACIS (US)

// Contiguous US, Alaska, Hawaii, Puerto Rico. ACIS covers territories too,
// but these boxes are where its stations are dense enough to trust.
const US_BOXES = [
  [24, -125, 50, -66],
  [51, -170, 72, -129],
  [18.5, -161, 22.5, -154],
  [17.8, -67.5, 18.6, -65],
];
export const inACIS = (lat, lon) => US_BOXES.some(([s, w, n, e]) => lat >= s && lat <= n && lon >= w && lon <= e);

/**
 * ThreadEx records ("Denver Area", DENthr 9) stitch a city's stations into one
 * long official record, but they have no coordinates, so a box search never
 * returns them. Their IDs are an FAA code plus "thr", and every station that
 * carried that code is part of the record, so each one is placed at the
 * nearest station carrying the code (sid type 3). (Denver's spans Central
 * Park, 14 km from downtown, and the airport, 31 km out.)
 */
export function threadCandidates(threads, meta, lat, lon) {
  const anchors = new Map();
  for (const m of meta ?? []) {
    const [slon, slat] = m.ll ?? [];
    if (!Number.isFinite(slat)) continue;
    const distanceKm = km(lat, lon, slat, slon);
    for (const sid of m.sids ?? []) {
      if (!sid.endsWith(' 3')) continue;
      const code = sid.slice(0, -2);
      const best = anchors.get(code);
      if (!best || distanceKm < best.distanceKm) anchors.set(code, { m, slat, slon, distanceKm });
    }
  }
  const out = [];
  for (const t of threads ?? []) {
    const sid = (t.sids ?? []).find((x) => x.endsWith('thr 9'));
    const anchor = sid && anchors.get(sid.slice(0, -'thr 9'.length));
    if (!anchor) continue;
    out.push({ name: t.name, state: anchor.m.state ?? null, sids: [sid], ll: [anchor.slon, anchor.slat], valid_daterange: t.valid_daterange });
  }
  return out;
}

/** Current stations from ACIS StnMeta results, best first (see the score below). */
export function rankStations(meta, lat, lon, today, threads = []) {
  const recent = addDays(today, -21);
  const candidates = [];
  meta = [...threadCandidates(threads, meta, lat, lon), ...(meta ?? [])];
  for (const m of meta) {
    const [mx] = m.valid_daterange ?? [];
    if (!mx?.length || mx[1] < recent) continue; // no current temperature record
    const [slon, slat] = m.ll ?? [];
    if (!Number.isFinite(slat)) continue;
    const distanceKm = km(lat, lon, slat, slon);
    const threaded = (m.sids ?? []).find((s) => s.endsWith(' 9'));
    const years = (Date.parse(mx[1]) - Date.parse(mx[0])) / (365.25 * DAY_MS);
    // A ThreadEx city record within 30 km wins: it's the official record
    // people quote. Otherwise prefer long records, then nearness.
    const score = (threaded && distanceKm <= 30 ? 1000 : 0) + Math.min(years, 90) - distanceKm * 0.8;
    const sid = threaded ?? (m.sids ?? []).find((s) => s.endsWith(' 6')) ?? m.sids?.[0];
    if (sid && years >= 20) candidates.push({ sid, name: m.name, state: m.state ?? null, lat: slat, lon: slon, distanceKm, from: mx[0], threaded: Boolean(threaded && sid === threaded), score });
  }
  candidates.sort((a, b) => b.score - a.score);
  return candidates;
}

/** The top-ranked station, before checking its data. */
export const chooseStation = (meta, lat, lon, today, threads) => rankStations(meta, lat, lon, today, threads)[0] ?? null;

/** Share of days from `from` to `to` (inclusive) with a high temperature. */
export function coverage(daily, from, to) {
  const days = Math.round((Date.parse(to) - Date.parse(from)) / DAY_MS) + 1;
  if (days <= 0) return 0;
  let have = 0;
  daily.time.forEach((day, i) => {
    if (day >= from && day <= to && daily.temperature_2m_max[i] !== null) have += 1;
  });
  return have / days;
}

export const MIN_COVERAGE = 0.8;
/**
 * StnMeta's date range spans first to last report, gaps included: a closed
 * air base whose ID came back decades later looks like a long record. So
 * check the data: at least 80% of days since 1991 (or the station's start)
 * for the normals, and 80% of the past year (a few weeks' lag allowed).
 */
export function hasUsableRecord(daily, station, today) {
  const since = station.from > '1991-01-01' ? station.from : '1991-01-01';
  const yearAgo = addDays(today, -386);
  const lagged = addDays(today, -21);
  return coverage(daily, since, lagged) >= MIN_COVERAGE && coverage(daily, yearAgo, lagged) >= MIN_COVERAGE;
}

const F_TO_C = (f) => ((f - 32) * 5) / 9;
/** ACIS values are strings: "M" missing, "T" trace, "S" part of a later total, sometimes with a flag letter. */
export function acisNumber(v, kind) {
  if (v === 'T') return 0;
  const n = parseFloat(v);
  if (!Number.isFinite(n)) return null;
  return kind === 'temp' ? Math.round(F_TO_C(n) * 10) / 10 : Math.round(n * 25.4 * 10) / 10;
}

export function acisToDaily(rows) {
  const daily = { time: [], temperature_2m_max: [], temperature_2m_min: [], precipitation_sum: [] };
  for (const [day, tmax, tmin, pcpn] of rows ?? []) {
    daily.time.push(day);
    daily.temperature_2m_max.push(acisNumber(tmax, 'temp'));
    daily.temperature_2m_min.push(acisNumber(tmin, 'temp'));
    daily.precipitation_sum.push(acisNumber(pcpn, 'precip'));
  }
  return daily;
}

async function acis(path, body) {
  const res = await fetch(`${ACIS}/${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'User-Agent': USER_AGENT },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(20000),
  });
  if (!res.ok) throw httpError(502, `ACIS answered ${res.status}`);
  const data = await res.json();
  if (data.error) throw httpError(502, `ACIS: ${data.error}`);
  return data;
}

async function cached(key, ttl, ctx, build) {
  const cache = caches.default;
  const req = new Request(`https://cache.weatherwitch.internal/${key}`);
  const hit = await cache.match(req);
  if (hit) return hit.json();
  const value = await build();
  ctx.waitUntil(cache.put(req, new Response(JSON.stringify(value), { headers: { 'Cache-Control': `max-age=${ttl}` } })));
  return value;
}

export async function acisRecord(lat, lon, ctx, today = iso(new Date())) {
  // Station lists change rarely: cache per ~10 km cell for a week.
  const cell = `${lat.toFixed(1)},${lon.toFixed(1)}`;
  const meta = await cached(`acis-meta/${cell}`, 7 * 86400, ctx, () =>
    acis('StnMeta', {
      bbox: [lon - 0.45, lat - 0.35, lon + 0.45, lat + 0.35].map((n) => n.toFixed(3)).join(','),
      elems: 'maxt,mint,pcpn',
      meta: 'name,state,sids,ll,valid_daterange',
    }).then((d) => d.meta ?? [])
  );
  // ThreadEx records per state (a few per state) change about never: a month.
  const states = [...new Set(meta.map((m) => m.state).filter(Boolean))];
  const threads = (
    await Promise.all(
      states.map((state) =>
        cached(`acis-threads/${state}`, 30 * 86400, ctx, () =>
          acis('StnMeta', { state, elems: 'maxt', meta: 'name,sids,valid_daterange' }).then((d) => (d.meta ?? []).filter((m) => (m.sids ?? []).some((x) => x.endsWith('thr 9'))))
        ).catch(() => [])
      )
    )
  ).flat();
  // A station's record gains one day a day: cache it for 12 hours.
  const dataFor = (station) =>
    cached(`acis-data/${station.sid.replace(' ', '_')}/${today}`, 12 * 3600, ctx, () =>
      acis('StnData', { sid: station.sid, sdate: START, edate: today, elems: 'maxt,mint,pcpn' })
    ).then((d) => acisToDaily(d.data));
  // Try the best three; remember the first with a usable record for a week (null: use the archive).
  // v2: choices made before ThreadEx records could be found.
  const station = await cached(`acis-choice/v2/${cell}`, 7 * 86400, ctx, async () => {
    for (const candidate of rankStations(meta, lat, lon, today, threads).slice(0, 3)) {
      if (hasUsableRecord(await dataFor(candidate), candidate, today)) return candidate;
    }
    return null;
  });
  if (!station) return null;
  return {
    source: 'acis',
    station: { name: station.name, state: station.state, distanceKm: Math.round(station.distanceKm), threaded: station.threaded, from: station.from },
    daily: await dataFor(station),
  };
}

// ------------------------------------------------- Open-Meteo archive (elsewhere)

/** Center of the 0.25° ERA5 cell holding the point. */
export const cellOf = (lat, lon) => `${(Math.round(lat * 4) / 4).toFixed(2)},${(Math.round(lon * 4) / 4).toFixed(2)}`;
const VARS = ['temperature_2m_max', 'temperature_2m_min', 'precipitation_sum', 'wind_gusts_10m_max', 'wind_direction_10m_dominant'];
const KEYS = ['tmax', 'tmin', 'precip', 'gust', 'dir'];

async function refund(env, cost) {
  await env.DB.prepare('UPDATE weather_om_budget SET used = MAX(0, used - ?) WHERE day = ?').bind(cost, iso(new Date())).run();
}

/**
 * Fetches and stores a range. If Open-Meteo refused the request outright
 * (an HTTP error) it wasn't counted there, so the budget is given back. A
 * timeout may still have been counted upstream, so that spend stands.
 */
async function fetchAndStore(env, cell, from, to, cost) {
  try {
    await storeYears(env, cell, await fetchArchive(env, cell, from, to));
  } catch (err) {
    if (!['TimeoutError', 'AbortError'].includes(err?.name)) await refund(env, cost);
    throw err;
  }
}

async function spend(env, cost) {
  const day = iso(new Date());
  const row = await env.DB.prepare('SELECT used FROM weather_om_budget WHERE day = ?').bind(day).first();
  if ((row?.used ?? 0) + cost > DAILY_BUDGET) return false;
  await env.DB.prepare('INSERT INTO weather_om_budget (day, used) VALUES (?, ?) ON CONFLICT(day) DO UPDATE SET used = used + excluded.used')
    .bind(day, cost)
    .run();
  return true;
}

async function fetchArchive(env, cell, from, to) {
  const [lat, lon] = cell.split(',');
  const prefix = env.OPEN_METEO_API_KEY ? 'customer-' : '';
  const url = new URL(`https://${prefix}archive-api.open-meteo.com/v1/archive`);
  url.search = new URLSearchParams({ latitude: lat, longitude: lon, start_date: from, end_date: to, daily: VARS.join(','), timezone: 'GMT' });
  if (env.OPEN_METEO_API_KEY) url.searchParams.set('apikey', env.OPEN_METEO_API_KEY);
  const res = await fetch(url, { signal: AbortSignal.timeout(110000) });
  if (!res.ok) throw httpError(res.status === 429 ? 503 : 502, `Open-Meteo archive answered ${res.status}`);
  return (await res.json()).daily;
}

/** Splits an Open-Meteo daily block into one row per year. */
export function byYear(daily) {
  const years = new Map();
  (daily?.time ?? []).forEach((day, i) => {
    const y = Number(day.slice(0, 4));
    if (!years.has(y)) years.set(y, { start: day, tmax: [], tmin: [], precip: [], gust: [], dir: [] });
    const row = years.get(y);
    VARS.forEach((v, k) => row[KEYS[k]].push(daily[v]?.[i] ?? null));
  });
  return years;
}

async function storeYears(env, cell, daily) {
  const years = byYear(daily);
  if (!years.size) return;
  const existing = await env.DB.prepare(`SELECT year, data FROM weather_archive_years WHERE cell = ? AND year IN (${[...years.keys()].map(() => '?').join(',')})`)
    .bind(cell, ...years.keys())
    .all();
  const stmts = [];
  for (const [year, row] of years) {
    const old = existing.results?.find((r) => r.year === year);
    let merged = row;
    if (old) {
      // Append new days to a partly stored year (keep the earlier days).
      const prev = JSON.parse(old.data);
      const keep = daysBetween(prev.start, row.start) - 1;
      merged = prev.start <= row.start
        ? Object.fromEntries([['start', prev.start], ...KEYS.map((k) => [k, [...prev[k].slice(0, keep), ...row[k]]])])
        : row;
    }
    stmts.push(env.DB.prepare('INSERT OR REPLACE INTO weather_archive_years (cell, year, data) VALUES (?, ?, ?)').bind(cell, year, JSON.stringify(merged)));
  }
  await env.DB.batch(stmts);
}

async function claim(env, cell) {
  const until = new Date(Date.now() + 2 * 60000).toISOString();
  const now = new Date().toISOString();
  const res = await env.DB.prepare('UPDATE weather_archive_cells SET busy_until = ? WHERE cell = ? AND (busy_until IS NULL OR busy_until < ?)')
    .bind(until, cell, now)
    .run();
  return res.meta?.changes === 1;
}

/** Makes sure the cell has data through `end`; on first visit fetches the newest 30 years. Returns false if over budget. */
export async function fillCell(env, cell, end) {
  const row = await env.DB.prepare('SELECT first_day, last_day FROM weather_archive_cells WHERE cell = ?').bind(cell).first();
  if (!row) {
    const from = `${Number(end.slice(0, 4)) - FIRST_YEARS + 1}-01-01`;
    const cost = omCost(daysBetween(from, end));
    if (!(await spend(env, cost))) return false;
    await env.DB.prepare("INSERT OR IGNORE INTO weather_archive_cells (cell, first_day, last_day, busy_until) VALUES (?, ?, ?, ?)")
      .bind(cell, from, from, new Date(Date.now() + 2 * 60000).toISOString())
      .run();
    await fetchAndStore(env, cell, from, end, cost);
    await env.DB.prepare("UPDATE weather_archive_cells SET last_day = ?, busy_until = NULL, updated_at = datetime('now') WHERE cell = ?").bind(end, cell).run();
    return true;
  }
  if (row.last_day >= end) return true;
  if (!(await claim(env, cell))) return true; // another request is topping it up; serve what's stored
  const from = addDays(row.last_day, 1);
  const cost = omCost(daysBetween(from, end));
  if (!(await spend(env, cost))) {
    await env.DB.prepare('UPDATE weather_archive_cells SET busy_until = NULL WHERE cell = ?').bind(cell).run();
    return true; // slightly old data beats no data
  }
  await fetchAndStore(env, cell, from, end, cost);
  await env.DB.prepare("UPDATE weather_archive_cells SET last_day = ?, busy_until = NULL, updated_at = datetime('now') WHERE cell = ?").bind(end, cell).run();
  return true;
}

export async function readCell(env, cell) {
  const { results = [] } = await env.DB.prepare('SELECT year, data FROM weather_archive_years WHERE cell = ? ORDER BY year').bind(cell).all();
  const daily = { time: [], ...Object.fromEntries(VARS.map((v) => [v, []])) };
  for (const r of results) {
    const row = JSON.parse(r.data);
    row.tmax.forEach((_, i) => {
      daily.time.push(addDays(row.start, i));
      VARS.forEach((v, k) => daily[v].push(row[KEYS[k]][i]));
    });
  }
  return daily;
}

/** Cron: backfill one older decade for the cell that most needs it, if the budget allows. */
export async function runRecordsBackfill(env) {
  if (!env.DB) return;
  const row = await env.DB.prepare('SELECT cell, first_day FROM weather_archive_cells WHERE first_day > ? AND (busy_until IS NULL OR busy_until < ?) ORDER BY updated_at DESC LIMIT 1')
    .bind(START, new Date().toISOString())
    .first();
  if (!row) return;
  const to = addDays(row.first_day, -1);
  const fromYear = Math.max(1940, Number(to.slice(0, 4)) - BACKFILL_YEARS + 1);
  const from = `${fromYear}-01-01`;
  // Leave room for visitors: backfill only uses the first half of the budget.
  const used = (await env.DB.prepare('SELECT used FROM weather_om_budget WHERE day = ?').bind(iso(new Date())).first())?.used ?? 0;
  const cost = omCost(daysBetween(from, to));
  if (used + cost > DAILY_BUDGET / 2) return;
  if (!(await claim(env, row.cell)) || !(await spend(env, cost))) return;
  await fetchAndStore(env, row.cell, from, to, cost);
  await env.DB.prepare("UPDATE weather_archive_cells SET first_day = ?, busy_until = NULL WHERE cell = ?").bind(from, row.cell).run();
}

// ----------------------------------------------------------------- route

export async function handleRecords(request, env, ctx) {
  const url = new URL(request.url);
  const { lat, lon } = readPlace(url);
  const today = iso(new Date());
  const headers = { 'Cache-Control': 'public, max-age=21600' };

  if (inACIS(lat, lon)) {
    try {
      const record = await acisRecord(lat, lon, ctx, today);
      if (record) return json(record, 200, headers);
    } catch (err) {
      console.error('ACIS failed, using the archive', err);
    }
  }

  if (!env.DB) throw httpError(501, 'Records storage is not configured');
  const cell = cellOf(lat, lon);
  const end = addDays(today, -ARCHIVE_LAG_DAYS);
  const ok = await fillCell(env, cell, end);
  const daily = await readCell(env, cell);
  if (!ok && !daily.time.length) {
    throw httpError(503, 'So many places were looked up today that new records will be ready tomorrow');
  }
  return json(
    { source: 'open-meteo', cell, coverage: { from: daily.time[0] ?? null, to: daily.time.at(-1) ?? null, complete: daily.time[0] === START }, daily },
    200,
    headers
  );
}
