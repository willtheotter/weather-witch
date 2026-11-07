// Fetch helper with timeouts, retries, request de-duplication and caching.

const memory = new Map(); // url -> { time, data }
const inflight = new Map(); // url -> Promise
const STORAGE_PREFIX = 'ww-cache:';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function buildUrl(base, params = {}) {
  const url = new URL(base);
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null) continue;
    url.searchParams.set(key, Array.isArray(value) ? value.join(',') : String(value));
  }
  return url;
}

function readStored(key) {
  try {
    const raw = localStorage.getItem(STORAGE_PREFIX + key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function writeStored(key, entry) {
  try {
    localStorage.setItem(STORAGE_PREFIX + key, JSON.stringify(entry));
  } catch {
    // Quota exceeded or storage blocked: memory cache still works.
  }
}

async function fetchWithRetry(url, { retries, timeout, headers, method, body }) {
  let lastError;
  for (let attempt = 0; attempt <= retries; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeout);
    let retryable = true;
    try {
      const res = await fetch(url, { headers, method, body, signal: controller.signal });
      if (res.ok) return await res.json();
      lastError = new Error(`${url.hostname} responded with ${res.status}`);
      retryable = res.status >= 500 || res.status === 429;
    } catch (err) {
      lastError = err.name === 'AbortError' ? new Error(`${url.hostname} took too long to respond`) : err;
    } finally {
      clearTimeout(timer);
    }
    if (!retryable || attempt === retries) break;
    await sleep(600 * 2 ** attempt);
  }
  throw lastError;
}

/**
 * GET JSON.
 * Options:
 *  ttl       - ms to reuse a cached response (0 = no caching)
 *  persist   - also keep the response in localStorage (survives reloads)
 *  staleOk   - if the network fails, return an expired persisted copy
 *              (marked with `__stale: true`) so the app works offline
 */
export async function getJSON(base, params = {}, options = {}) {
  const { ttl = 0, persist = false, staleOk = false, retries = 2, timeout = 20000, headers } = options;
  const url = base instanceof URL ? base : buildUrl(base, params);
  const key = url.toString();
  const now = Date.now();

  if (ttl) {
    const hit = memory.get(key) ?? (persist ? readStored(key) : null);
    if (hit && now - hit.time < ttl) return hit.data;
  }
  if (inflight.has(key)) return inflight.get(key);

  const request = fetchWithRetry(url, { retries, timeout, headers })
    .then((data) => {
      if (ttl) {
        const entry = { time: Date.now(), data };
        memory.set(key, entry);
        if (persist) writeStored(key, entry);
      }
      return data;
    })
    .catch((err) => {
      if (staleOk) {
        const old = memory.get(key) ?? readStored(key);
        if (old) return { ...old.data, __stale: true, __staleTime: old.time };
      }
      throw err;
    })
    .finally(() => inflight.delete(key));

  inflight.set(key, request);
  return request;
}

export async function sendJSON(url, { method = 'POST', body, headers = {}, retries = 1, timeout = 30000 } = {}) {
  return fetchWithRetry(new URL(url), {
    retries,
    timeout,
    method,
    body: body === undefined ? undefined : JSON.stringify(body),
    headers: { 'Content-Type': 'application/json', ...headers },
  });
}
