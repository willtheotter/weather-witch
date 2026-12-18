// Fetch helper with timeouts, retries, request de-duplication, caching and
// cancellation.

const memory = new Map(); // url -> { time, data }
const inflight = new Map(); // url -> { promise, controller, waiters }
const STORAGE_PREFIX = 'ww-cache:';
// Refresh floors: cached answers for matching URLs that are older than a
// floor's time don't count as fresh. name -> { test(url), time }
const floors = new Map();

/**
 * Makes cached answers for URLs matching `test` stale as of now, so the next
 * request goes to the network (a Refresh button). Saved copies stay on hand as
 * the offline fallback. Calling again with the same `name` moves its floor.
 */
export function invalidateCache(name, test = () => true) {
  floors.set(name, { test, time: Date.now() });
  for (const key of memory.keys()) if (test(key)) memory.delete(key);
}

const floorFor = (key) => {
  let floor = 0;
  for (const f of floors.values()) if (f.time > floor && f.test(key)) floor = f.time;
  return floor;
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const abortError = () => new DOMException('The request was cancelled', 'AbortError');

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

/** `cancel` (optional AbortSignal) stops the current attempt and any retries. */
async function fetchWithRetry(url, { retries, timeout, headers, method, body, cancel }) {
  let lastError;
  for (let attempt = 0; attempt <= retries; attempt++) {
    if (cancel?.aborted) throw abortError();
    const controller = new AbortController();
    const onCancel = () => controller.abort();
    cancel?.addEventListener('abort', onCancel);
    const timer = setTimeout(() => controller.abort(), timeout);
    let retryable = true;
    try {
      const res = await fetch(url, { headers, method, body, signal: controller.signal });
      if (res.ok) return await res.json();
      // Our own Worker explains a refusal in plain words ({ error }); keep that for the page.
      const reason = res.status >= 500 && /weatherwitch/.test(url.hostname) ? (await res.json().catch(() => null))?.error : null;
      lastError = Object.assign(new Error(`${url.hostname} responded with ${res.status}`), { status: res.status, reason: typeof reason === 'string' ? reason : null });
      retryable = res.status >= 500 || res.status === 429;
    } catch (err) {
      if (cancel?.aborted) throw abortError();
      lastError = err.name === 'AbortError' ? new Error(`${url.hostname} took too long to respond`) : err;
    } finally {
      clearTimeout(timer);
      cancel?.removeEventListener('abort', onCancel);
    }
    if (!retryable || attempt === retries) break;
    await sleep(600 * 2 ** attempt);
  }
  throw lastError;
}

/** Resolves like `promise`, but rejects early (for this caller only) if `signal` aborts. */
function forCaller(promise, signal, release) {
  if (!signal) return promise;
  if (signal.aborted) {
    release();
    return Promise.reject(abortError());
  }
  return new Promise((resolve, reject) => {
    const onAbort = () => {
      release();
      reject(abortError());
    };
    signal.addEventListener('abort', onAbort, { once: true });
    promise.then(
      (v) => {
        signal.removeEventListener('abort', onAbort);
        resolve(v);
      },
      (e) => {
        signal.removeEventListener('abort', onAbort);
        reject(e);
      }
    );
  });
}

/**
 * GET JSON.
 * Options:
 *  ttl       - ms to reuse a cached response (0 = no caching)
 *  persist   - also keep the response in localStorage (survives reloads)
 *  staleOk   - if the network fails, return an expired persisted copy
 *              (marked with `__stale: true`) so the app works offline
 *  signal    - AbortSignal. Aborting rejects this caller with an AbortError;
 *              the network request itself is cancelled once every caller
 *              waiting on the same URL has given up.
 */
export async function getJSON(base, params = {}, options = {}) {
  return (await getJSONEntry(base, params, options)).data;
}

/**
 * Like getJSON, but resolves to `{ data, time, stale }`, where `time` is when
 * the data was fetched from the network (not when it was read from cache).
 * The provider adapters use this to report each source's last good fetch.
 */
export async function getJSONEntry(base, params = {}, options = {}) {
  const { ttl = 0, persist = false, staleOk = false, retries = 2, timeout = 20000, headers, signal } = options;
  const url = base instanceof URL ? base : buildUrl(base, params);
  const key = url.toString();
  const now = Date.now();

  if (ttl) {
    const hit = memory.get(key) ?? (persist ? readStored(key) : null);
    if (hit && now - hit.time < ttl && hit.time >= floorFor(key)) return { data: hit.data, time: hit.time, stale: false };
  }

  let entry = inflight.get(key);
  if (!entry) {
    const controller = new AbortController();
    const promise = fetchWithRetry(url, { retries, timeout, headers, cancel: controller.signal })
      .then((data) => {
        const fresh = { time: Date.now(), data };
        if (ttl) {
          memory.set(key, fresh);
          if (persist) writeStored(key, fresh);
        }
        return { ...fresh, stale: false };
      })
      .catch((err) => {
        if (staleOk && err.name !== 'AbortError') {
          const old = memory.get(key) ?? readStored(key);
          if (old) return { data: { ...old.data, __stale: true, __staleTime: old.time }, time: old.time, stale: true };
        }
        throw err;
      })
      .finally(() => {
        if (inflight.get(key) === entry) inflight.delete(key);
      });
    entry = { promise, controller, waiters: 0 };
    inflight.set(key, entry);
  }

  entry.waiters += 1;
  const current = entry;
  // Callers without a signal never give up, so they keep the request alive.
  const release = () => {
    current.waiters -= 1;
    if (current.waiters > 0) return;
    current.controller.abort();
    // Forget it now, so a caller arriving before it settles (React's second
    // effect run, a quick re-render) starts afresh instead of joining an abort.
    if (inflight.get(key) === current) inflight.delete(key);
  };
  return forCaller(current.promise, signal, release);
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

export const isAbort = (err) => err?.name === 'AbortError';
