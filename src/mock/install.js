// Mock data mode in the browser. Data requests (everything but map tiles,
// glyphs and the site's own files) go to the dev server's /__mock/fetch,
// which answers from recorded responses, so working on the app never spends
// the live APIs' quotas. Loaded only when DATA_MODE isn't 'live'.
const TILE_PATH = /\.(png|jpe?g|webp|pbf|mvt|gif|svg|woff2?|ttf)(\?|$)|\/tiles?\/|\/tile\.py|\/cache\/tile|\/fonts\/|\/sprites?\//i;
const TILE_HOSTS = new Set([
  'tiles.openfreemap.org', 'tilecache.rainviewer.com', 'server.arcgisonline.com', 'tile.opentopomap.org',
  'basemap.nationalmap.gov', 'a.tile.openstreetmap.org', 'b.tile.openstreetmap.org', 'c.tile.openstreetmap.org',
]);

const passthrough = (u) => !/^https?:$/.test(u.protocol) || u.origin === location.origin || TILE_HOSTS.has(u.hostname) || TILE_PATH.test(u.pathname);

/** `mode` is 'mock' (answer from recordings) or 'record' (go live and save each JSON answer). */
export function installMockFetch(mode) {
  const live = window.fetch.bind(window);
  window.fetch = async (input, init = {}) => {
    const href = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    const u = new URL(href, location.href);
    const method = (init.method ?? (typeof input === 'object' && 'method' in input ? input.method : 'GET')).toUpperCase();
    if (passthrough(u)) return live(input, init);
    if (mode === 'record') {
      const res = await live(input, init);
      const type = res.headers.get('content-type') ?? '';
      if (method === 'GET' && res.ok) {
        const save = (payload) => live('/__mock/record', { method: 'POST', body: JSON.stringify({ url: u.href, status: res.status, ...payload }) });
        if (/json/.test(type)) res.clone().json().then((body) => save({ body })).catch(() => {});
        else if (/octet-stream|grib/.test(type) || /\/gfs\//.test(u.pathname)) {
          res
            .clone()
            .arrayBuffer()
            .then((buf) => {
              let bin = '';
              const bytes = new Uint8Array(buf);
              for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
              return save({ base64: btoa(bin) });
            })
            .catch(() => {});
        }
      }
      return res;
    }
    // Writes (push subscriptions, feedback) succeed without going anywhere.
    if (method !== 'GET') return new Response(JSON.stringify({ ok: true, mock: true }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    return live(`/__mock/fetch?url=${encodeURIComponent(u.href)}`, { signal: init.signal });
  };
}

/** A small fixed label so a screenshot or a demo never passes recorded data off as live. */
export function showMockBadge(mode) {
  const badge = document.createElement('div');
  badge.className = 'mock-badge';
  badge.textContent = mode === 'record' ? 'RECORDING' : 'MOCK DATA';
  badge.title = mode === 'record' ? 'Live data, saved to mock/recorded/' : 'Recorded responses from mock/recorded/, not live data';
  Object.assign(badge.style, {
    position: 'fixed', top: '6px', left: '50%', transform: 'translateX(-50%)', zIndex: '2147483000',
    padding: '2px 8px', borderRadius: '999px', font: '700 11px/1.4 system-ui, sans-serif', letterSpacing: '0.06em',
    background: '#fde68a', color: '#3b2400', boxShadow: '0 1px 4px rgba(0,0,0,.35)', pointerEvents: 'none',
  });
  document.body.appendChild(badge);
}

