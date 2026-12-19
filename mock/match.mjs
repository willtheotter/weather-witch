// Mock data mode: picks a recorded response for a request and makes it look
// current. Runs in the dev server (mock/vitePlugin.mjs), never in the browser
// bundle, and is pure so it can be unit-tested.
//
// A request matches a recording by host and path first, then by its
// parameters. Parameters that only say *where* or *when* (coordinates, dates,
// bounding boxes) don't count, so one recording serves every place. Dates in
// the recording are moved forward by whole days, so "today" in the fixture is
// today in the app, and coordinates are rewritten to the ones requested.

/** Parameters that vary by place or time and never decide which recording fits. */
const VOLATILE = new Set([
  'latitude', 'longitude', 'lat', 'lon', 'lng', 'point', 'points', 'bbox', 'geometry', 'extent',
  'start_date', 'end_date', 'start', 'end', 'date', 'dates', 'sdate', 'edate', 'begin_date',
  'x', 'y', 'z', 'name', 'q', 'query', 'station', 'stations', 'sid', 'sites', 'site', 'id',
  'distance', 'radius', 'area', 'zone', '_', 't', 'cb',
]);

/** Hosts and paths that are free, keyless map imagery: these stay live even in mock mode. */
const TILE_HOSTS = [
  'tiles.openfreemap.org', 'tilecache.rainviewer.com', 'server.arcgisonline.com', 'tile.opentopomap.org',
  'basemap.nationalmap.gov', 'a.tile.openstreetmap.org', 'b.tile.openstreetmap.org', 'c.tile.openstreetmap.org',
];
const TILE_PATH = /\.(png|jpe?g|webp|pbf|mvt|gif|svg|woff2?|ttf)(\?|$)|\/tiles?\/|\/tile\.py|\/cache\/tile|\/fonts\/|\/sprites?\/|\/cgi-bin\/wms\//i;

/** True when mock mode should let this URL go to the network as-is (map tiles, glyphs, sprites). */
export function isPassthrough(url) {
  const u = typeof url === 'string' ? new URL(url) : url;
  if (TILE_HOSTS.includes(u.hostname)) return true;
  return TILE_PATH.test(u.pathname);
}

/** `api.weatherwitch.app/om/api/v1/forecast` and `api.open-meteo.com/v1/forecast` are the same recording. */
export function canonical(url) {
  const u = typeof url === 'string' ? new URL(url) : url;
  let host = u.hostname;
  let path = u.pathname;
  const om = path.match(/^\/om\/([a-z-]+)(\/.*)$/);
  if (om) {
    host = `${om[1]}.open-meteo.com`;
    path = om[2];
  } else if (host === 'localhost' || host === '127.0.0.1' || /weatherwitch/.test(host)) {
    host = 'weather-witch-api';
  }
  // Coordinates and ids in the path (/points/34.05,-118.24, /gridpoints/LOX/154,44) are volatile too.
  const segments = path.split('/').map((s) => (/^-?\d|,/.test(s) ? '*' : s));
  const params = {};
  for (const [k, v] of u.searchParams) params[k] = v;
  return { host, path: segments.join('/'), segments, params };
}

/** The key a recording is stored under: host, path and the non-volatile parameters. */
export function signature(url) {
  const { host, path, params } = canonical(url);
  const kept = Object.keys(params)
    .filter((k) => !VOLATILE.has(k.toLowerCase()))
    .sort()
    .map((k) => `${k}=${params[k]}`);
  return `${host}${path}${kept.length ? `?${kept.join('&')}` : ''}`;
}

/**
 * Picks the best recording for `url` from `entries` ([{ signature, url, ... }]),
 * or null when nothing on the same host fits.
 */
export function pickRecording(url, entries) {
  const want = canonical(url);
  const wantSig = signature(url);
  let best = null;
  let bestScore = -Infinity;
  for (const entry of entries) {
    if (entry.signature === wantSig) return entry;
    const have = canonical(entry.url);
    if (have.host !== want.host) continue;
    let score = 0;
    if (have.path === want.path) score += 1000;
    else {
      const n = Math.min(have.segments.length, want.segments.length);
      for (let i = 0; i < n && have.segments[i] === want.segments[i]; i++) score += 10;
      if (have.segments.length !== want.segments.length) score -= 50;
    }
    for (const [k, v] of Object.entries(want.params)) {
      if (VOLATILE.has(k.toLowerCase())) continue;
      if (have.params[k] === v) score += 5;
      else if (k in have.params) {
        // Same variable list in a different order, or one list containing the other.
        const a = new Set(v.split(','));
        const b = have.params[k].split(',');
        const shared = b.filter((x) => a.has(x)).length;
        score += shared === a.size ? 4 : shared ? 1 : -3;
      } else score -= 2;
    }
    if (score > bestScore) {
      bestScore = score;
      best = entry;
    }
  }
  // A different path on the same host is a guess too far (a route the app never recorded).
  return best && bestScore >= 1000 - 50 * 4 ? best : null;
}

const ISO_DATE = /^(\d{4}-\d{2}-\d{2})(T[\d:.]+(?:Z|[+-]\d{2}:?\d{2})?)?$/;

/** Whole days from `fromDay` to `toDay` (YYYY-MM-DD strings or Dates), in ms. */
export function dayDelta(from, to) {
  const day = (d) => Date.UTC(...(typeof d === 'string' ? d.slice(0, 10).split('-').map((n, i) => (i === 1 ? n - 1 : +n)) : [d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()]));
  return day(to) - day(from);
}

function shiftIso(value, ms) {
  const m = value.match(ISO_DATE);
  if (!m) return value;
  if (!m[2]) return new Date(Date.parse(`${m[1]}T00:00:00Z`) + ms).toISOString().slice(0, 10);
  // Keep the original's format and offset: shift only the wall-clock part.
  const offset = m[2].match(/(Z|[+-]\d{2}:?\d{2})$/)?.[1] ?? '';
  const local = Date.parse(`${m[1]}${m[2].replace(/(Z|[+-]\d{2}:?\d{2})$/, '')}Z`);
  if (Number.isNaN(local)) return value;
  const out = new Date(local + ms).toISOString();
  const seconds = /T\d{2}:\d{2}:\d{2}/.test(m[2]);
  const millis = /\.\d+/.test(m[2]);
  return `${out.slice(0, millis ? 23 : seconds ? 19 : 16)}${offset}`;
}

const TIME_KEY = /(^|_)(time|times|date|dates|valid|issued|effective|onset|expires|ends|sent|updated|generated|timestamp|observed|datetime|validtime|valid_time|starttime|endtime|start|end)(_|$)/i;

function shiftNumber(n, ms) {
  if (n > 1e12 && n < 2e13) return n + ms; // epoch milliseconds
  if (n > 1e9 && n < 2e10) return n + ms / 1000; // epoch seconds
  return n;
}

/** Moves every date and timestamp in `body` forward by `ms` (a whole number of days). */
export function shiftTimes(body, ms, key = '') {
  if (!ms) return body;
  if (typeof body === 'string') return shiftIso(body, ms);
  if (typeof body === 'number') return TIME_KEY.test(key) ? shiftNumber(body, ms) : body;
  if (Array.isArray(body)) return body.map((v) => shiftTimes(v, ms, key));
  if (body && typeof body === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(body)) out[k] = shiftTimes(v, ms, k);
    return out;
  }
  return body;
}

const list = (v) => (v == null ? [] : String(v).split(',').map(Number).filter((n) => Number.isFinite(n)));

/**
 * Open-Meteo answers several locations with an array, one per requested
 * point. Makes the recording's array as long as the request asks for, and
 * puts the requested coordinates on each item.
 */
export function fitLocations(body, url) {
  const { params } = canonical(url);
  const lats = list(params.latitude);
  const lons = list(params.longitude);
  if (!lats.length || lats.length !== lons.length) return body;
  const place = (item, i) =>
    item && typeof item === 'object' && 'latitude' in item ? { ...item, latitude: lats[i], longitude: lons[i] } : item;
  if (Array.isArray(body)) {
    if (!body.length) return body;
    return lats.map((_, i) => place(body[i % body.length], i));
  }
  if (lats.length > 1) return lats.map((_, i) => place(body, i));
  return place(body, 0);
}

/** The recorded response made current for `url`, recorded on `recordedAt` (ISO), served `now`. */
export function present(entry, body, url, now = new Date()) {
  const want = canonical(url).params;
  const have = canonical(entry.url).params;
  // A date-range request (the archive, a Past page) lines the recording up with the dates asked for.
  // Archive routes keyed by one date or time (fires, fronts) line up the same way.
  const from = have.start_date ?? have.date ?? have.time ?? entry.recordedAt;
  const to = want.start_date ?? want.date ?? want.time ?? now;
  return fitLocations(shiftTimes(body, dayDelta(from, to)), url);
}
