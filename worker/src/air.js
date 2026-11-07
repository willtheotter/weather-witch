// Air quality monitors from EPA AirNow for the Weather Witch Worker.
//
//   GET /air/sensors?south=&west=&north=&east=
//     Latest AQI per monitor (PM2.5 and ozone; the higher one wins).
//
//   GET /air/history?id=&lat=&lon=
//     The past 24 hours of hourly AQI for one monitor, for its details card.
//
// Needs a free AirNow key (https://docs.airnowapi.org/):
//   npx wrangler secret put AIRNOW_API_KEY

import { fetchJSON, httpError, num, qs, readBox, titleCase, withCache } from './shared.js';

const AIRNOW = 'https://www.airnowapi.org/aq/data/';
const MAX_BOX_DEG2 = 200;

export async function handleAir(request, env, ctx) {
  if (request.method !== 'GET') return null;
  const url = new URL(request.url);
  if (url.pathname === '/air/sensors') return withCache(request, ctx, 20 * 60, () => sensors(url.searchParams, env));
  if (url.pathname === '/air/history') return withCache(request, ctx, 20 * 60, () => history(url.searchParams, env));
  return null;
}

const hourStamp = (d) => d.toISOString().slice(0, 13);
const PARAMETERS = { 'PM2.5': 'PM2.5', PM25: 'PM2.5', OZONE: 'Ozone', O3: 'Ozone' };

async function sensors(params, env) {
  if (!env.AIRNOW_API_KEY) throw httpError(501, 'the AirNow key isn’t set up on the server');
  const { south, west, north, east } = readBox(params, MAX_BOX_DEG2);

  const rows = await fetchJSON(
    `${AIRNOW}?${qs({
      startDate: hourStamp(new Date(Date.now() - 3 * 60 * 60 * 1000)),
      endDate: hourStamp(new Date()),
      parameters: 'PM25,OZONE',
      BBOX: [west, south, east, north].join(','),
      dataType: 'A',
      format: 'application/json',
      verbose: '1',
      monitorType: '0',
      includerawconcentrations: '0',
      API_KEY: env.AIRNOW_API_KEY,
    })}`
  );

  // Latest reading per monitor and pollutant, then the worst pollutant per monitor.
  const sites = new Map();
  for (const r of Array.isArray(rows) ? rows : []) {
    const aqi = num(r.AQI);
    const lat = num(r.Latitude);
    const lon = num(r.Longitude);
    if (aqi === null || aqi < 0 || lat === null || lon === null) continue;
    const id = r.FullAQSCode || r.IntlAQSCode || `${lat},${lon}`;
    const parameter = PARAMETERS[String(r.Parameter).toUpperCase()] ?? r.Parameter;
    const time = String(r.UTC ?? '');
    const site = sites.get(id) ?? {
      id,
      name: titleCase(r.SiteName) || 'Air monitor',
      agency: r.AgencyName ?? null,
      latitude: lat,
      longitude: lon,
      readings: {},
    };
    const prev = site.readings[parameter];
    if (!prev || time > prev.time) site.readings[parameter] = { aqi, time };
    sites.set(id, site);
  }

  const out = [];
  for (const site of sites.values()) {
    const [parameter, worst] = Object.entries(site.readings).sort((a, b) => b[1].aqi - a[1].aqi)[0];
    const { readings, ...rest } = site;
    out.push({ ...rest, aqi: worst.aqi, parameter, time: worst.time, readings });
  }
  return { sensors: out };
}

async function history(params, env) {
  if (!env.AIRNOW_API_KEY) throw httpError(501, 'the AirNow key isn’t set up on the server');
  const lat = num(params.get('lat'));
  const lon = num(params.get('lon'));
  const id = params.get('id') ?? '';
  if (lat === null || lon === null) throw httpError(400, 'lat and lon are required');

  const d = 0.02; // a tiny box around the monitor
  const rows = await fetchJSON(
    `${AIRNOW}?${qs({
      startDate: hourStamp(new Date(Date.now() - 25 * 60 * 60 * 1000)),
      endDate: hourStamp(new Date()),
      parameters: 'PM25,OZONE',
      BBOX: [lon - d, lat - d, lon + d, lat + d].join(','),
      dataType: 'A',
      format: 'application/json',
      verbose: '1',
      monitorType: '0',
      includerawconcentrations: '0',
      API_KEY: env.AIRNOW_API_KEY,
    })}`
  );

  const list = (Array.isArray(rows) ? rows : []).filter((r) => !id || (r.FullAQSCode || r.IntlAQSCode) === id);
  const byTime = new Map();
  let name = null;
  for (const r of list) {
    const aqi = num(r.AQI);
    if (aqi === null || aqi < 0) continue;
    name ??= titleCase(r.SiteName);
    const time = String(r.UTC ?? '');
    const entry = byTime.get(time) ?? { time, pm25: null, ozone: null };
    if (PARAMETERS[String(r.Parameter).toUpperCase()] === 'Ozone') entry.ozone = aqi;
    else entry.pm25 = aqi;
    byTime.set(time, entry);
  }
  const series = [...byTime.values()].sort((a, b) => (a.time < b.time ? -1 : 1));
  if (!series.length) throw httpError(404, 'this monitor reported nothing in the past day');
  return { id, name, series };
}
