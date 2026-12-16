// Checks every API and tile server Weather Witch depends on.
// Run from the project folder:   node scripts/check-apis.mjs
// Optional: API=https://your-worker.workers.dev node scripts/check-apis.mjs
//
// Each line shows ✔ / ✘, the HTTP status, how long it took, and a short
// note about what came back. 429 means "rate limited": the service works, but
// you've sent it too many requests recently.

const API = process.env.API ?? 'https://api.weatherwitch.app';
const LA = { lat: 34.05, lon: -118.24 };
const BOX = { south: 33.6, west: -118.8, north: 34.5, east: -117.6 };
const box = new URLSearchParams(Object.entries(BOX).map(([k, v]) => [k, String(v)])).toString();
const agent = { 'User-Agent': 'WeatherWitch API check (weatherwitch.app)' };

const results = [];

async function check(group, name, url, { expect = 'json', note, headers = {} } = {}) {
  const started = Date.now();
  try {
    const res = await fetch(url, { headers: { ...agent, ...headers }, signal: AbortSignal.timeout(25000) });
    const ms = Date.now() - started;
    let detail = '';
    let body = null;
    if (expect === 'json') {
      const text = await res.text();
      try {
        body = JSON.parse(text);
      } catch {
        detail = `not JSON: ${text.slice(0, 80).replace(/\s+/g, ' ')}`;
      }
      if (body && !res.ok) detail = body.error ?? body.reason ?? body.message ?? JSON.stringify(body).slice(0, 100);
      else if (body && note) detail = note(body);
    } else {
      const type = res.headers.get('content-type') ?? '';
      const size = (await res.arrayBuffer()).byteLength;
      detail = `${type.split(';')[0]}, ${size.toLocaleString()} bytes`;
      if (res.ok && !type.startsWith('image/')) detail = `expected an image, got ${detail}`;
    }
    const ok = res.ok && !/^not JSON|^expected an image/.test(detail);
    results.push({ group, name, ok, status: res.status, ms, detail });
    return ok ? body : null;
  } catch (err) {
    results.push({ group, name, ok: false, status: '—', ms: Date.now() - started, detail: err.name === 'TimeoutError' ? 'timed out after 25 s' : err.message });
    return null;
  }
}

const count = (n, what) => `${(n ?? 0).toLocaleString()} ${what}`;

// ---------- Your Worker ----------
const health = await check('Worker', 'Health check', `${API}/`, {
  note: (b) => `db ${b.db ? 'connected' : 'MISSING'}; keys: ${Object.entries(b.keys ?? {}).map(([k, v]) => `${k} ${v ? '✓' : '·'}`).join(', ')}`,
});
await check('Worker', 'Reservoirs', `${API}/water/reservoirs`, { note: (b) => `${count(b.reservoirs?.length, 'reservoirs')} (NRCS ${b.sources?.nrcs ? 'ok' : 'down'}, DWR ${b.sources?.cdec ? 'ok' : 'down'})` });
await check('Worker', 'Reservoir history (Castaic)', `${API}/water/reservoir?id=cdec:CAS`, { note: (b) => count(b.series?.length, 'days') });
const rivers = await check('Worker', 'River gauges (LA)', `${API}/water/rivers?${box}`, {
  note: (b) => {
    const classed = (b.gauges ?? []).filter((g) => g.status !== 'unknown').length;
    return `${count(b.gauges?.length, 'gauges')}, ${classed} compared with normal`;
  },
});
const gaugeId = rivers?.gauges?.[0]?.id;
if (gaugeId) await check('Worker', `Gauge history (${gaugeId})`, `${API}/water/gauge?id=${gaugeId}`, { note: (b) => `${count(b.series?.length, 'hours')}, now ${b.latest?.status}` });
const snow = await check('Worker', 'Snowpack', `${API}/water/snow`, { note: (b) => count(b.stations?.length, 'SNOTEL sites') });
const snowId = snow?.stations?.[0]?.id;
if (snowId) await check('Worker', `Snow season (${snowId})`, `${API}/water/snow/history?id=${encodeURIComponent(snowId)}`, { note: (b) => count(b.series?.length, 'days') });
const air = await check('Worker', 'Air monitors (LA)', `${API}/air/sensors?${box}`, { note: (b) => count(b.sensors?.length, 'monitors') });
const sensor = air?.sensors?.[0];
if (sensor) {
  await check('Worker', `Air history (${sensor.name})`, `${API}/air/history?id=${sensor.id}&lat=${sensor.latitude}&lon=${sensor.longitude}`, {
    note: (b) => count(b.series?.length, 'hours'),
  });
}
await check('Worker', 'ENSO', `${API}/enso`, { note: (b) => `now ${b.current?.phase} (${b.current?.anomaly})` });
await check('Worker', 'Seasonal outlook', `${API}/outlook?lat=${LA.lat}&lon=${LA.lon}`);
await check('Worker', 'CO₂', `${API}/co2`);
await check('Worker', 'Fire hotspots (LA)', `${API}/fires/hotspots?${box}`, { note: (b) => count(b.count ?? b.features?.length ?? b.length, 'detections') });

// ---------- Weather and ocean (Open-Meteo, called from the browser) ----------
await check('Open-Meteo', 'Forecast', `https://api.open-meteo.com/v1/forecast?latitude=${LA.lat}&longitude=${LA.lon}&current=temperature_2m`, {
  note: (b) => `now ${b.current?.temperature_2m} °C`,
});
await check('Open-Meteo', 'Air quality (smoke)', `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${LA.lat}&longitude=${LA.lon}&current=us_aqi`, {
  note: (b) => `AQI ${b.current?.us_aqi}`,
});
await check('Open-Meteo', 'Marine (ocean, off Santa Monica)', 'https://marine-api.open-meteo.com/v1/marine?latitude=33.9&longitude=-118.6&current=wave_height,sea_surface_temperature', {
  note: (b) => `waves ${b.current?.wave_height} m, sea ${b.current?.sea_surface_temperature} °C`,
});
await check('Open-Meteo', 'Elevation', `https://api.open-meteo.com/v1/elevation?latitude=${LA.lat}&longitude=${LA.lon}`, { note: (b) => `${b.elevation?.[0]} m` });

// ---------- Hazards ----------
await check('Hazards', 'NWS alerts map (LA)', `https://mapservices.weather.noaa.gov/eventdriven/rest/services/WWA/watch_warn_adv/MapServer/1/query?where=1%3D1&geometry=${BOX.west},${BOX.south},${BOX.east},${BOX.north}&geometryType=esriGeometryEnvelope&inSR=4326&outFields=prod_type&returnGeometry=false&f=json`, {
  note: (b) => count(b.features?.length, 'active alert areas'),
});
await check('Hazards', 'NWS alerts at a point', `https://api.weather.gov/alerts/active?point=${LA.lat},${LA.lon}`, { note: (b) => count(b.features?.length, 'alerts') });
await check('Hazards', 'USGS earthquakes (week)', 'https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_week.geojson', { note: (b) => count(b.features?.length, 'quakes') });
await check('Hazards', 'NWS river forecasts (LA)', `https://mapservices.weather.noaa.gov/eventdriven/rest/services/water/riv_gauges/MapServer/15/query?where=1%3D1&geometry=${BOX.west},${BOX.south},${BOX.east},${BOX.north}&geometryType=esriGeometryEnvelope&inSR=4326&outFields=gaugelid,status&returnGeometry=false&f=json`, {
  note: (b) => count(b.features?.length, 'forecast points'),
});
await check('Hazards', 'NASA EONET world events', 'https://eonet.gsfc.nasa.gov/api/v3/events?status=open&days=30&limit=50', {
  note: (b) => count(b.events?.length, 'open events (first 50)'),
});
await check('Hazards', 'RainViewer radar index', 'https://api.rainviewer.com/public/weather-maps.json', { note: (b) => count(b.radar?.past?.length, 'radar frames') });

// ---------- Map tiles (zoom 6 tile over Southern California) ----------
await check('Tiles', 'Esri base map', 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/6/25/10', { expect: 'image' });
await check('Tiles', 'Esri hillshade', 'https://server.arcgisonline.com/ArcGIS/rest/services/Elevation/World_Hillshade/MapServer/tile/6/25/10', { expect: 'image' });
await check('Tiles', 'Satellite clouds (IEM GOES-West)', 'https://mesonet.agron.iastate.edu/cache/tile.py/1.0.0/goes_west_conus_ch13/6/10/25.png', { expect: 'image' });
await check('Tiles', 'USGS waterways', 'https://basemap.nationalmap.gov/arcgis/rest/services/USGSHydroCached/MapServer/tile/6/25/10', { expect: 'image' });
await check('Tiles', 'OpenTopoMap (Terrain style)', 'https://a.tile.opentopomap.org/6/10/25.png', { expect: 'image' });
await check('Tiles', '3D elevation (AWS)', 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/6/10/25.png', { expect: 'image' });

// ---------- Report ----------
let group = '';
for (const r of results) {
  if (r.group !== group) {
    group = r.group;
    console.log(`\n${group}`);
  }
  const mark = r.ok ? '✔' : r.status === 429 ? '⏳' : '✘';
  console.log(`  ${mark} ${r.name.padEnd(38)} ${String(r.status).padStart(3)}  ${String(r.ms).padStart(5)} ms  ${r.detail}`);
}
const failed = results.filter((r) => !r.ok);
const limited = failed.filter((r) => r.status === 429);
console.log(`\n${results.length - failed.length} of ${results.length} working.`);
if (limited.length) console.log(`⏳ ${limited.length} rate limited (429): wait a few minutes and run again.`);
if (health && !health.db) console.log('⚠ The Worker has no database binding.');
process.exitCode = failed.length - limited.length > 0 ? 1 : 0;
