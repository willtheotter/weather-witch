// Web Push for Weather Witch.
//
// Pushes carry no payload: the push just wakes the device's service worker,
// which then asks POST /push/pending for its queued messages. That avoids
// payload encryption entirely; only the VAPID signature is needed.
//
// Secrets: VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY (from `npx web-push generate-vapid-keys`)
// Var:     VAPID_SUBJECT (a URL or mailto: the push services can contact)
//
//   GET  /push/key          → { publicKey }
//   POST /push/subscribe    { subscription, places }  → { ok }
//   POST /push/unsubscribe  { endpoint }               → { ok }
//   POST /push/pending      { endpoint }               → { messages }

import { httpError, json } from './http.js';

const MAX_PLACES = 10;
const enc = new TextEncoder();

const b64urlToBytes = (s) => {
  const pad = '='.repeat((4 - (s.length % 4)) % 4);
  const bin = atob((s + pad).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
};
const bytesToB64url = (bytes) => {
  let bin = '';
  for (const b of new Uint8Array(bytes)) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

export async function subscriptionId(endpoint) {
  const hash = await crypto.subtle.digest('SHA-256', enc.encode(endpoint));
  return bytesToB64url(hash).slice(0, 22);
}

let signingKey = null;
async function vapidKey(env) {
  if (signingKey) return signingKey;
  if (!env.VAPID_PUBLIC_KEY || !env.VAPID_PRIVATE_KEY) throw httpError(503, 'Push notifications are not configured');
  const pub = b64urlToBytes(env.VAPID_PUBLIC_KEY); // 65 bytes: 0x04 || x || y
  const jwk = {
    kty: 'EC',
    crv: 'P-256',
    x: bytesToB64url(pub.slice(1, 33)),
    y: bytesToB64url(pub.slice(33, 65)),
    d: env.VAPID_PRIVATE_KEY,
    ext: true,
  };
  signingKey = await crypto.subtle.importKey('jwk', jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  return signingKey;
}

async function vapidJwt(env, audience) {
  const header = bytesToB64url(enc.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const claims = bytesToB64url(
    enc.encode(
      JSON.stringify({ aud: audience, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: env.VAPID_SUBJECT || 'https://weatherwitch.app' })
    )
  );
  const unsigned = `${header}.${claims}`;
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, await vapidKey(env), enc.encode(unsigned));
  return `${unsigned}.${bytesToB64url(sig)}`;
}

/**
 * Wakes one device. Returns 'ok', 'gone' (subscription expired: delete it)
 * or 'error'.
 */
export async function sendTickle(env, endpoint, { urgent = false } = {}) {
  const jwt = await vapidJwt(env, new URL(endpoint).origin);
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: {
      Authorization: `vapid t=${jwt}, k=${env.VAPID_PUBLIC_KEY}`,
      TTL: String(12 * 3600),
      Urgency: urgent ? 'high' : 'normal',
      'Content-Length': '0',
    },
  });
  if (res.status === 404 || res.status === 410) return 'gone';
  return res.ok ? 'ok' : 'error';
}

async function readBody(request) {
  try {
    return await request.json();
  } catch {
    throw httpError(400, 'Invalid JSON');
  }
}

function cleanPlaces(list) {
  if (!Array.isArray(list)) return [];
  return list
    .map((p) => ({
      name: typeof p?.name === 'string' ? p.name.slice(0, 80) : 'Saved place',
      latitude: Number(p?.latitude),
      longitude: Number(p?.longitude),
    }))
    .filter((p) => Number.isFinite(p.latitude) && Number.isFinite(p.longitude) && Math.abs(p.latitude) <= 90 && Math.abs(p.longitude) <= 180)
    .slice(0, MAX_PLACES);
}

const validEndpoint = (s) => typeof s === 'string' && /^https:\/\//.test(s) && s.length < 1000;

export async function handlePush(request, env) {
  const { pathname } = new URL(request.url);

  if (pathname === '/push/key') {
    if (!env.VAPID_PUBLIC_KEY) throw httpError(503, 'Push notifications are not configured');
    return json({ publicKey: env.VAPID_PUBLIC_KEY }, 200, { 'Cache-Control': 'public, max-age=86400' });
  }
  if (request.method !== 'POST') throw httpError(405, 'Use POST');
  const body = await readBody(request);

  if (pathname === '/push/subscribe') {
    const endpoint = body?.subscription?.endpoint;
    if (!validEndpoint(endpoint)) throw httpError(400, 'Invalid subscription');
    const id = await subscriptionId(endpoint);
    const places = JSON.stringify(cleanPlaces(body.places));
    await env.DB.prepare(
      `INSERT INTO weather_push_subscriptions (id, endpoint, places) VALUES (?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET places = excluded.places, failures = 0`
    )
      .bind(id, endpoint, places)
      .run();
    return json({ ok: true, id });
  }

  if (pathname === '/push/prefs') {
    // Quiet hours for this device: { endpoint, quiet: { start, end, tz } | null }.
    if (!validEndpoint(body?.endpoint)) throw httpError(400, 'Invalid endpoint');
    if (!env.PREFS) throw httpError(503, 'Preferences are not set up');
    const id = await subscriptionId(body.endpoint);
    const q = body.quiet;
    const hour = (h) => Number.isInteger(h) && h >= 0 && h <= 23;
    if (q === null || q === undefined) await env.PREFS.delete(`push:prefs:${id}`);
    else if (hour(q.start) && hour(q.end) && typeof q.tz === 'string' && q.tz.length < 64) {
      await env.PREFS.put(`push:prefs:${id}`, JSON.stringify({ quiet: { start: q.start, end: q.end, tz: q.tz } }));
    } else throw httpError(400, 'Quiet hours need start and end hours (0–23) and a time zone');
    return json({ ok: true });
  }

  if (pathname === '/push/unsubscribe') {
    if (!validEndpoint(body?.endpoint)) throw httpError(400, 'Invalid endpoint');
    const id = await subscriptionId(body.endpoint);
    if (env.PREFS) await env.PREFS.delete(`push:prefs:${id}`);
    await env.DB.batch([
      env.DB.prepare('DELETE FROM weather_push_subscriptions WHERE id = ?').bind(id),
      env.DB.prepare('DELETE FROM weather_push_queue WHERE subscription_id = ?').bind(id),
      env.DB.prepare('DELETE FROM weather_push_sent WHERE subscription_id = ?').bind(id),
    ]);
    return json({ ok: true });
  }

  if (pathname === '/push/pending') {
    if (!validEndpoint(body?.endpoint)) throw httpError(400, 'Invalid endpoint');
    const id = await subscriptionId(body.endpoint);
    const { results } = await env.DB.prepare(
      'SELECT id, title, body, tag, url FROM weather_push_queue WHERE subscription_id = ? ORDER BY id LIMIT 5'
    )
      .bind(id)
      .all();
    if (results?.length) {
      await env.DB.prepare(`DELETE FROM weather_push_queue WHERE subscription_id = ? AND id <= ?`)
        .bind(id, results[results.length - 1].id)
        .run();
    }
    return json({ messages: (results ?? []).map(({ id: _, ...m }) => m) }, 200, { 'Cache-Control': 'no-store' });
  }

  throw httpError(404, 'Not found');
}
