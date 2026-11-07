// Water routes for the Weather Witch Worker (wired up through maps.js).
//
//   GET /water/reservoirs
//     Storage for western US reservoirs (NRCS AWDB, BOR network) plus major
//     California reservoirs (DWR CDEC, which NRCS doesn't carry).
//
//   GET /water/rivers?south=&west=&north=&east=
//     USGS stream gauges in the box with their latest flow, each classed against
//     the day-of-year percentiles for today (the National Water Dashboard method).
//
//   GET /water/snow
//     SNOTEL snow water equivalent with the percent of median for the date.
//
//   Details for the click-through cards:
//   GET /water/reservoir?id=nrcs:<triplet> | cdec:<station>   past year of storage
//   GET /water/gauge?id=USGS-<number>                          past 7 days of flow + normal range
//   GET /water/flood?id=<NWS gauge id>                         observed + forecast stage
//   GET /water/snow/history?id=sntl:<triplet>                  this season vs last season and median
//
// Optional secret: USGS_API_KEY (free, https://api.waterdata.usgs.gov/signup/)
// raises USGS rate limits:  npx wrangler secret put USGS_API_KEY

import { chunk, daysAgo, DAY_MS, fetchJSON, httpError, isoDay, num, pool, qs, readBox, titleCase, withCache } from './shared.js';

const AWDB = 'https://wcc.sc.egov.usda.gov/awdbRestApi/services/v1';
const CDEC = 'https://cdec.water.ca.gov/dynamicapp/req/JSONDataServlet';
const USGS = 'https://api.waterdata.usgs.gov/ogcapi/v0/collections';
const USGS_STATS = 'https://api.waterdata.usgs.gov/statistics/v0/observationNormals';
const NWPS = 'https://api.water.noaa.gov/nwps/v1/gauges';

const MAX_GAUGES = 400;
const MAX_BOX_DEG2 = 40;

// Major California reservoirs: CDEC station, capacity in acre-feet (DWR listing).
const CA_RESERVOIRS = [
  { id: 'SHA', name: 'Shasta Lake', lat: 40.72, lon: -122.42, capacity: 4552000 },
  { id: 'ORO', name: 'Lake Oroville', lat: 39.54, lon: -121.49, capacity: 3537577 },
  { id: 'CLE', name: 'Trinity Lake', lat: 40.8, lon: -122.76, capacity: 2447650 },
  { id: 'NML', name: 'New Melones Lake', lat: 37.95, lon: -120.53, capacity: 2400000 },
  { id: 'SNL', name: 'San Luis Reservoir', lat: 37.06, lon: -121.07, capacity: 2041000 },
  { id: 'DNP', name: 'Don Pedro Reservoir', lat: 37.7, lon: -120.42, capacity: 2030000 },
  { id: 'BER', name: 'Lake Berryessa', lat: 38.51, lon: -122.1, capacity: 1602000 },
  { id: 'EXC', name: 'Lake McClure', lat: 37.59, lon: -120.26, capacity: 1024600 },
  { id: 'PNF', name: 'Pine Flat Lake', lat: 36.83, lon: -119.33, capacity: 1000000 },
  { id: 'FOL', name: 'Folsom Lake', lat: 38.71, lon: -121.16, capacity: 977000 },
  { id: 'BUL', name: 'New Bullards Bar', lat: 39.39, lon: -121.14, capacity: 966000 },
  { id: 'DMV', name: 'Diamond Valley Lake', lat: 33.69, lon: -117.03, capacity: 810000 },
  { id: 'ISB', name: 'Lake Isabella', lat: 35.65, lon: -118.47, capacity: 568000 },
  { id: 'MIL', name: 'Millerton Lake', lat: 37.0, lon: -119.7, capacity: 520500 },
  { id: 'CMN', name: 'Camanche Reservoir', lat: 38.22, lon: -121.02, capacity: 417120 },
  { id: 'WRS', name: 'Lake Sonoma', lat: 38.72, lon: -123.01, capacity: 381000 },
  { id: 'HTH', name: 'Hetch Hetchy Reservoir', lat: 37.95, lon: -119.79, capacity: 360400 },
  { id: 'CAS', name: 'Castaic Lake', lat: 34.52, lon: -118.61, capacity: 323700 },
  { id: 'CSI', name: 'Lake Casitas', lat: 34.39, lon: -119.33, capacity: 254000 },
  { id: 'CCH', name: 'Lake Cachuma', lat: 34.58, lon: -119.98, capacity: 193305 },
  { id: 'PYM', name: 'Pyramid Lake', lat: 34.65, lon: -118.76, capacity: 169901 },
  { id: 'PRR', name: 'Lake Perris', lat: 33.86, lon: -117.17, capacity: 131452 },
  { id: 'COY', name: 'Lake Mendocino', lat: 39.2, lon: -123.18, capacity: 122400 },
  { id: 'SVL', name: 'Silverwood Lake', lat: 34.29, lon: -117.32, capacity: 74970 },
];

export async function handleWater(request, env, ctx) {
  if (request.method !== 'GET') return null;
  const url = new URL(request.url);
  if (url.pathname === '/water/reservoirs') return withCache(request, ctx, 3 * 60 * 60, () => reservoirs());
  if (url.pathname === '/water/rivers') return withCache(request, ctx, 15 * 60, () => rivers(url.searchParams, env));
  if (url.pathname === '/water/snow') return withCache(request, ctx, 3 * 60 * 60, () => snowpack());
  if (url.pathname === '/water/snow/history') return withCache(request, ctx, 3 * 60 * 60, () => snowHistory(url.searchParams));
  if (url.pathname === '/water/reservoir') return withCache(request, ctx, 6 * 60 * 60, () => reservoirDetail(url.searchParams));
  if (url.pathname === '/water/gauge') return withCache(request, ctx, 30 * 60, () => gaugeDetail(url.searchParams, env));
  if (url.pathname === '/water/flood') return withCache(request, ctx, 30 * 60, () => floodDetail(url.searchParams));
  return null;
}

// ---------- reservoirs ----------

async function reservoirs() {
  const [west, california] = await Promise.allSettled([awdbReservoirs(), cdecReservoirs()]);
  let list = west.value ?? [];
  // Prefer DWR's figures for California when they came through.
  if (california.status === 'fulfilled') list = list.filter((r) => !r.id.includes(':CA:')).concat(california.value);
  if (!list.length) throw httpError(502, 'No reservoir source answered');
  return {
    reservoirs: list,
    sources: { nrcs: west.status === 'fulfilled', cdec: california.status === 'fulfilled' },
    updated: new Date().toISOString(),
  };
}

async function awdbReservoirs() {
  const stations = await fetchJSON(
    `${AWDB}/stations?${qs({ stationTriplets: '*:*:BOR', elements: 'RESC', returnReservoirMetadata: 'true', activeOnly: 'true' })}`
  );

  const sites = new Map();
  for (const s of Array.isArray(stations) ? stations : []) {
    const meta = s.reservoirMetadata ?? {};
    const capacity = num(meta.capacity) ?? num(meta.usableCapacity) ?? num(meta.totalCapacity);
    const lat = num(s.latitude);
    const lon = num(s.longitude);
    if (!s.stationTriplet || !capacity || capacity <= 0 || lat === null || lon === null) continue;
    sites.set(s.stationTriplet, {
      id: `nrcs:${s.stationTriplet}`,
      name: titleCase(s.name) || s.stationTriplet,
      latitude: lat,
      longitude: lon,
      capacity,
      source: 'NRCS',
    });
  }

  const begin = isoDay(daysAgo(14));
  const end = isoDay(new Date());
  const batches = await pool(chunk([...sites.keys()], 50), 4, (batch) =>
    fetchJSON(
      `${AWDB}/data?${qs({
        stationTriplets: batch.join(','),
        elements: 'RESC',
        duration: 'DAILY',
        beginDate: begin,
        endDate: end,
        centralTendencyType: 'MEDIAN',
      })}`
    ).catch(() => [])
  );

  const out = [];
  for (const station of batches.flat()) {
    const site = sites.get(station?.stationTriplet);
    if (!site) continue;
    const series = (station.data ?? []).find((d) => d.stationElement?.elementCode === 'RESC') ?? station.data?.[0];
    const latest = [...(series?.values ?? [])].reverse().find((v) => num(v.value) !== null);
    if (!latest) continue;
    const storage = num(latest.value);
    const median = num(latest.median) ?? num(latest.centralTendency);
    out.push({
      ...site,
      storage,
      percentFull: (storage / site.capacity) * 100,
      percentOfMedian: median && median > 0 ? (storage / median) * 100 : null,
      date: String(latest.date).slice(0, 10),
    });
  }
  return out;
}

async function cdecReservoirs() {
  const rows = await fetchJSON(
    `${CDEC}?${qs({
      Stations: CA_RESERVOIRS.map((r) => r.id).join(','),
      SensorNums: '15', // reservoir storage, acre-feet
      dur_code: 'D',
      Start: isoDay(daysAgo(10)),
      End: isoDay(new Date()),
    })}`
  );

  const latest = new Map();
  for (const row of Array.isArray(rows) ? rows : []) {
    const value = num(row.value);
    if (value === null || value < 0) continue; // CDEC marks gaps as -9999
    const prev = latest.get(row.stationId);
    if (!prev || String(row.date) > String(prev.date)) latest.set(row.stationId, { value, date: String(row.date) });
  }

  return CA_RESERVOIRS.flatMap((r) => {
    const l = latest.get(r.id);
    if (!l) return [];
    return [
      {
        id: `cdec:${r.id}`,
        name: r.name,
        latitude: r.lat,
        longitude: r.lon,
        capacity: r.capacity,
        storage: l.value,
        percentFull: (l.value / r.capacity) * 100,
        percentOfMedian: null,
        date: l.date.slice(0, 10),
        source: 'CDEC',
      },
    ];
  });
}

// ---------- rivers ----------

async function rivers(params, env) {
  const { south, west, north, east } = readBox(params, MAX_BOX_DEG2);

  const bbox = [west, south, east, north].join(',');
  const headers = env.USGS_API_KEY ? { 'X-Api-Key': env.USGS_API_KEY } : {};

  const [latest, places] = await Promise.allSettled([
    fetchJSON(`${USGS}/latest-continuous/items?${qs({ f: 'json', bbox, parameter_code: '00060', limit: '5000' })}`, headers),
    fetchJSON(
      `${USGS}/monitoring-locations/items?${qs({
        f: 'json',
        bbox,
        site_type: 'Stream',
        properties: 'monitoring_location_name',
        skipGeometry: 'true',
        limit: '10000',
      })}`,
      headers
    ),
  ]);
  if (latest.status === 'rejected') throw latest.reason;

  const names = new Map(
    (places.value?.features ?? []).map((f) => [f.id ?? f.properties?.id, titleCase(f.properties?.monitoring_location_name)])
  );

  const cutoff = Date.now() - 3 * DAY_MS;
  const bySite = new Map();
  for (const f of latest.value?.features ?? []) {
    const p = f.properties ?? {};
    const id = p.monitoring_location_id;
    const flow = num(p.value);
    const [lon, lat] = f.geometry?.coordinates ?? [];
    if (!id || flow === null || flow < 0 || !Number.isFinite(lat) || !Number.isFinite(lon)) continue;
    if (Date.parse(p.time) < cutoff) continue; // stale or offline gauge
    if (!bySite.has(id)) bySite.set(id, { id, name: names.get(id) || id, latitude: lat, longitude: lon, flow, time: p.time });
  }

  // Keep the biggest rivers when a view holds more gauges than we can class.
  const all = [...bySite.values()].sort((a, b) => b.flow - a.flow);
  const gauges = all.slice(0, MAX_GAUGES);
  const normals = await dayNormals(gauges.map((g) => g.id), headers);
  for (const g of gauges) g.status = classify(g.flow, normals.get(g.id));

  return { gauges, truncated: all.length > MAX_GAUGES };
}

async function dayNormals(ids, headers) {
  let md = isoDay(new Date()).slice(5);
  if (md === '02-29') md = '02-28';
  const out = new Map();
  await pool(chunk(ids, 40), 4, async (batch) => {
    const search = new URLSearchParams({
      computation_type: 'percentile',
      parameter_code: '00060',
      start_date: md,
      end_date: md,
      page_size: '1000',
    });
    for (const id of batch) search.append('monitoring_location_id', id);
    try {
      collectPercentiles(await fetchJSON(`${USGS_STATS}?${search}`, headers), null, md, out);
    } catch {
      // A failed batch just leaves those gauges as "no history for today".
    }
  });
  return out;
}

// The statistics API is in beta, so walk the response rather than trusting one
// exact shape: find day-of-year rows for `md` and remember which site owns them.
function collectPercentiles(node, site, md, out) {
  if (Array.isArray(node)) {
    for (const item of node) collectPercentiles(item, site, md, out);
    return;
  }
  if (!node || typeof node !== 'object') return;

  const here = node.monitoring_location_id ?? node.properties?.monitoring_location_id ?? site;
  if (node.time_of_year === md && node.time_of_year_type !== 'month_of_year' && here) {
    const bands = out.get(here) ?? new Map();
    if (Array.isArray(node.percentiles) && Array.isArray(node.values)) {
      node.percentiles.forEach((pct, i) => setBand(bands, pct, node.values[i]));
    } else if (node.percentile !== undefined && node.percentile !== null) {
      setBand(bands, node.percentile, node.value);
    } else if (node.computation === 'median') {
      setBand(bands, 50, node.value);
    }
    if (bands.size) out.set(here, bands);
    return;
  }

  for (const value of Object.values(node)) {
    if (value && typeof value === 'object') collectPercentiles(value, here, md, out);
  }
}

function setBand(bands, pct, value) {
  const p = num(pct);
  const v = num(value);
  if (p !== null && v !== null) bands.set(Math.round(p), v);
}

function classify(flow, bands) {
  if (!bands) return 'unknown';
  const [p10, p25, p75, p90] = [10, 25, 75, 90].map((p) => bands.get(p));
  if ([p10, p25, p75, p90].some((v) => v === undefined)) return 'unknown';
  if (flow < p10) return 'much-below';
  if (flow < p25) return 'below';
  if (flow <= p75) return 'normal';
  if (flow <= p90) return 'above';
  return 'much-above';
}

// ---------- snowpack ----------

async function snowpack() {
  const stations = await fetchJSON(
    `${AWDB}/stations?${qs({ stationTriplets: '*:*:SNTL', elements: 'WTEQ', activeOnly: 'true' })}`
  );

  const sites = new Map();
  for (const s of Array.isArray(stations) ? stations : []) {
    const lat = num(s.latitude);
    const lon = num(s.longitude);
    if (!s.stationTriplet || lat === null || lon === null) continue;
    sites.set(s.stationTriplet, {
      id: `sntl:${s.stationTriplet}`,
      name: titleCase(s.name) || s.stationTriplet,
      latitude: lat,
      longitude: lon,
      elevationFt: num(s.elevation),
    });
  }

  const begin = isoDay(daysAgo(7));
  const end = isoDay(new Date());
  const batches = await pool(chunk([...sites.keys()], 50), 4, (batch) =>
    fetchJSON(
      `${AWDB}/data?${qs({
        stationTriplets: batch.join(','),
        elements: 'WTEQ',
        duration: 'DAILY',
        beginDate: begin,
        endDate: end,
        centralTendencyType: 'MEDIAN',
      })}`
    ).catch(() => [])
  );

  const out = [];
  for (const station of batches.flat()) {
    const site = sites.get(station?.stationTriplet);
    if (!site) continue;
    const series = (station.data ?? []).find((d) => d.stationElement?.elementCode === 'WTEQ') ?? station.data?.[0];
    const latest = [...(series?.values ?? [])].reverse().find((v) => num(v.value) !== null);
    if (!latest) continue;
    const swe = Math.max(0, num(latest.value));
    const median = num(latest.median) ?? num(latest.centralTendency);
    out.push({
      ...site,
      sweIn: swe,
      medianIn: median,
      // Early season medians near zero make percentages meaningless.
      percentOfMedian: median !== null && median >= 0.5 ? (swe / median) * 100 : null,
      date: String(latest.date).slice(0, 10),
    });
  }
  return { stations: out, updated: new Date().toISOString() };
}

// ---------- details: reservoir history ----------

async function reservoirDetail(params) {
  const id = params.get('id') ?? '';
  if (id.startsWith('cdec:')) return cdecDetail(id.slice(5));
  if (id.startsWith('nrcs:')) return nrcsDetail(id.slice(5));
  throw httpError(400, 'unknown reservoir id');
}

async function nrcsDetail(triplet) {
  if (!/^[\w-]+:[A-Z]{2}:BOR$/.test(triplet)) throw httpError(400, 'bad station id');
  const [stations, data] = await Promise.all([
    fetchJSON(`${AWDB}/stations?${qs({ stationTriplets: triplet, returnReservoirMetadata: 'true' })}`),
    fetchJSON(
      `${AWDB}/data?${qs({
        stationTriplets: triplet,
        elements: 'RESC',
        duration: 'DAILY',
        beginDate: isoDay(daysAgo(365)),
        endDate: isoDay(new Date()),
        centralTendencyType: 'MEDIAN',
      })}`
    ),
  ]);
  const station = (Array.isArray(stations) ? stations : [])[0] ?? {};
  const meta = station.reservoirMetadata ?? {};
  const capacity = num(meta.capacity) ?? num(meta.usableCapacity) ?? num(meta.totalCapacity);
  const record = (Array.isArray(data) ? data : [])[0];
  const values = ((record?.data ?? []).find((d) => d.stationElement?.elementCode === 'RESC') ?? record?.data?.[0])?.values ?? [];
  const series = values
    .map((v) => ({ date: String(v.date).slice(0, 10), storage: num(v.value), normal: num(v.median) ?? num(v.centralTendency) }))
    .filter((p) => p.storage !== null || p.normal !== null);
  if (!series.some((p) => p.storage !== null)) throw httpError(404, 'no storage reported in the past year');
  return {
    id: `nrcs:${triplet}`,
    name: titleCase(station.name) || triplet,
    capacity,
    source: 'NRCS',
    url: `https://wcc.sc.egov.usda.gov/nwcc/site?sitenum=${triplet.split(':')[0]}`,
    series,
  };
}

async function cdecDetail(code) {
  const r = CA_RESERVOIRS.find((x) => x.id === code.toUpperCase());
  if (!r) throw httpError(404, 'unknown California reservoir');
  const rows = await fetchJSON(
    `${CDEC}?${qs({ Stations: r.id, SensorNums: '15', dur_code: 'D', Start: isoDay(daysAgo(731)), End: isoDay(new Date()) })}`
  );
  const byDate = new Map();
  for (const row of Array.isArray(rows) ? rows : []) {
    const v = num(row.value);
    if (v !== null && v >= 0) byDate.set(String(row.date).slice(0, 10), v);
  }
  // DWR's feed has no long-term average, so compare with the same day last year.
  const series = [];
  for (let i = 365; i >= 0; i--) {
    const day = daysAgo(i);
    const lastYear = new Date(day);
    lastYear.setUTCFullYear(lastYear.getUTCFullYear() - 1);
    series.push({ date: isoDay(day), storage: byDate.get(isoDay(day)) ?? null, lastYear: byDate.get(isoDay(lastYear)) ?? null });
  }
  if (!series.some((p) => p.storage !== null)) throw httpError(404, 'no storage reported in the past year');
  return {
    id: `cdec:${r.id}`,
    name: r.name,
    capacity: r.capacity,
    source: 'CDEC',
    url: `https://cdec.water.ca.gov/dynamicapp/staMeta?station_id=${r.id}`,
    series,
  };
}

// ---------- details: river gauge, past 7 days ----------

/** Averages readings into hourly points: [{ time (ISO hour), value }]. */
function hourly(points) {
  const buckets = new Map();
  for (const p of points) {
    const hour = `${String(p.time).slice(0, 13)}:00:00Z`;
    const b = buckets.get(hour) ?? { sum: 0, n: 0 };
    b.sum += p.value;
    b.n += 1;
    buckets.set(hour, b);
  }
  return [...buckets].sort(([a], [b]) => (a < b ? -1 : 1)).map(([time, b]) => ({ time, value: b.sum / b.n }));
}

// Day-of-year percentile rows for one site, keyed "MM-DD" → Map(percentile → value).
function collectByDay(node, out) {
  if (Array.isArray(node)) {
    for (const item of node) collectByDay(item, out);
    return;
  }
  if (!node || typeof node !== 'object') return;
  if (typeof node.time_of_year === 'string' && node.time_of_year.length === 5 && node.time_of_year_type !== 'month_of_year') {
    const bands = out.get(node.time_of_year) ?? new Map();
    if (Array.isArray(node.percentiles) && Array.isArray(node.values)) {
      node.percentiles.forEach((pct, i) => setBand(bands, pct, node.values[i]));
    } else if (node.percentile !== undefined && node.percentile !== null) {
      setBand(bands, node.percentile, node.value);
    }
    if (bands.size) out.set(node.time_of_year, bands);
    return;
  }
  for (const value of Object.values(node)) {
    if (value && typeof value === 'object') collectByDay(value, out);
  }
}

async function gaugeDetail(params, env) {
  const id = params.get('id') ?? '';
  if (!/^USGS-\d{8,15}$/.test(id)) throw httpError(400, 'bad gauge id');
  const headers = env.USGS_API_KEY ? { 'X-Api-Key': env.USGS_API_KEY } : {};

  const [flow, site] = await Promise.allSettled([
    fetchJSON(
      `${USGS}/continuous/items?${qs({
        f: 'json',
        monitoring_location_id: id,
        parameter_code: '00060',
        time: 'P7D',
        skipGeometry: 'true',
        properties: 'time,value',
        limit: '5000',
      })}`,
      headers
    ),
    fetchJSON(`${USGS}/monitoring-locations/items/${id}?f=json`, headers),
  ]);
  if (flow.status === 'rejected') throw flow.reason;

  const readings = (flow.value?.features ?? [])
    .map((f) => ({ time: f.properties?.time, value: num(f.properties?.value) }))
    .filter((p) => p.time && p.value !== null && p.value >= 0);
  const series = hourly(readings);
  if (!series.length) throw httpError(404, 'this gauge has no flow readings in the past week');

  // Normal range for each day shown, from the day-of-year percentiles.
  const days = [...new Set(series.map((p) => p.time.slice(5, 10)))].map((md) => (md === '02-29' ? '02-28' : md));
  const first = days[0];
  const last = days[days.length - 1];
  const ranges = first <= last ? [[first, last]] : [[first, '12-31'], ['01-01', last]];
  const normals = new Map();
  await Promise.all(
    ranges.map(async ([start, end]) => {
      const search = new URLSearchParams({
        computation_type: 'percentile',
        parameter_code: '00060',
        monitoring_location_id: id,
        start_date: start,
        end_date: end,
        page_size: '1000',
      });
      try {
        collectByDay(await fetchJSON(`${USGS_STATS}?${search}`, headers), normals);
      } catch {
        // Without normals the chart just has no shaded range.
      }
    })
  );

  const points = series.map((p) => {
    const bands = normals.get(p.time.slice(5, 10));
    return { time: p.time, flow: p.value, p25: bands?.get(25) ?? null, p75: bands?.get(75) ?? null };
  });
  const latest = series[series.length - 1];
  return {
    id,
    name: titleCase(site.value?.properties?.monitoring_location_name) || id,
    url: `https://waterdata.usgs.gov/monitoring-location/${id.slice(5)}/`,
    latest: { time: latest.time, flow: latest.value, status: classify(latest.value, normals.get(latest.time.slice(5, 10))) },
    series: points,
  };
}

// ---------- details: NWS river forecast point ----------

async function floodDetail(params) {
  const lid = (params.get('id') ?? '').toUpperCase();
  if (!/^[A-Z0-9]{3,6}$/.test(lid)) throw httpError(400, 'bad forecast point id');
  const [gauge, stageflow] = await Promise.allSettled([fetchJSON(`${NWPS}/${lid}`), fetchJSON(`${NWPS}/${lid}/stageflow`)]);
  const g = gauge.value ?? {};
  const sf = stageflow.value ?? {};

  const categories = g.flood?.categories ?? {};
  const thresholds = ['action', 'minor', 'moderate', 'major']
    .map((category) => ({ category, stage: num(categories[category]?.stage) }))
    .filter((t) => t.stage !== null && t.stage > -900);

  const read = (block) =>
    (block?.data ?? [])
      .map((d) => ({ time: d.validTime, value: num(d.primary) }))
      .filter((p) => p.time && p.value !== null && p.value > -900);
  const cutoff = Date.now() - 3 * DAY_MS;
  const observed = hourly(read(sf.observed).filter((p) => Date.parse(p.time) >= cutoff));
  const forecast = hourly(read(sf.forecast));
  const hydrograph = g.images?.hydrograph?.default ?? null;

  if (!observed.length && !forecast.length && !hydrograph) throw httpError(502, 'no forecast data for this point');
  return {
    id: lid,
    name: g.name ?? lid,
    units: sf.observed?.primaryUnits ?? sf.forecast?.primaryUnits ?? 'ft',
    thresholds,
    observed,
    forecast,
    hydrograph,
    url: `https://water.noaa.gov/gauges/${lid.toLowerCase()}`,
  };
}

// ---------- details: snowpack season ----------

async function snowHistory(params) {
  const triplet = (params.get('id') ?? '').replace(/^sntl:/, '');
  if (!/^[\w-]+:[A-Z]{2}:SNTL$/.test(triplet)) throw httpError(400, 'bad station id');

  // Water years run Oct 1 – Sep 30. Fetch last season too: its medians fill in
  // the dates this season hasn't reached yet, so the typical curve runs to the end.
  const now = new Date();
  const startYear = now.getUTCMonth() >= 9 ? now.getUTCFullYear() : now.getUTCFullYear() - 1;
  const data = await fetchJSON(
    `${AWDB}/data?${qs({
      stationTriplets: triplet,
      elements: 'WTEQ',
      duration: 'DAILY',
      beginDate: `${startYear - 1}-10-01`,
      endDate: isoDay(now),
      centralTendencyType: 'MEDIAN',
    })}`
  );
  const record = (Array.isArray(data) ? data : [])[0];
  const values = ((record?.data ?? []).find((d) => d.stationElement?.elementCode === 'WTEQ') ?? record?.data?.[0])?.values ?? [];
  const byDate = new Map(values.map((v) => [String(v.date).slice(0, 10), v]));

  const series = [];
  for (let t = Date.UTC(startYear, 9, 1); t < Date.UTC(startYear + 1, 9, 1); t += DAY_MS) {
    const date = isoDay(new Date(t));
    const prior = `${Number(date.slice(0, 4)) - 1}${date.slice(4)}`;
    const current = byDate.get(date);
    const previous = byDate.get(prior);
    series.push({
      date,
      swe: current ? num(current.value) : null,
      lastSeason: previous ? num(previous.value) : null,
      median: num(current?.median) ?? num(previous?.median),
    });
  }
  if (!series.some((p) => p.swe !== null || p.median !== null)) throw httpError(404, 'no snow data for this site');
  const peak = series.reduce((a, p) => (p.median !== null && (!a || p.median > a.median) ? p : a), null);
  return {
    id: `sntl:${triplet}`,
    url: `https://wcc.sc.egov.usda.gov/nwcc/site?sitenum=${triplet.split(':')[0]}`,
    series,
    typicalPeak: peak ? { date: peak.date, sweIn: peak.median } : null,
  };
}
