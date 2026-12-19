// Push notifications: subscribe this device so alerts arrive with the app closed.
import { weatherWitchApi } from '../data/providers/backend';
import { sendJSON } from './http.js';
import { BACKEND } from '../config.js';

export const pushSupported = () =>
  Boolean(BACKEND) && typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

function keyBytes(base64url) {
  const pad = '='.repeat((4 - (base64url.length % 4)) % 4);
  const raw = atob((base64url + pad).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

const slim = (list) =>
  list
    .filter(Boolean)
    .map((p) => ({ name: p.name, latitude: p.latitude, longitude: p.longitude }))
    .filter((p, i, all) => all.findIndex((q) => q.latitude.toFixed(2) === p.latitude.toFixed(2) && q.longitude.toFixed(2) === p.longitude.toFixed(2)) === i)
    .slice(0, 10);

async function registration() {
  const reg = await navigator.serviceWorker.ready;
  // Tell the service worker where to fetch queued messages after a push.
  reg.active?.postMessage({ type: 'ww-config', api: BACKEND });
  return reg;
}

/** Subscribes (or updates) this device for the given places. Returns true when push is active. */
export async function enablePush(places) {
  if (!pushSupported()) return false;
  const reg = await registration();
  let sub = await reg.pushManager.getSubscription();
  if (!sub) {
    const { publicKey } = await weatherWitchApi.get(`${BACKEND}/push/key`, {}, { ttl: 24 * 60 * 60 * 1000 });
    sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(publicKey) });
  }
  await sendJSON(`${BACKEND}/push/subscribe`, { body: { subscription: sub.toJSON(), places: slim(places) } });
  return true;
}

export async function disablePush() {
  if (!pushSupported()) return;
  const reg = await navigator.serviceWorker.ready;
  const sub = await reg.pushManager.getSubscription();
  if (!sub) return;
  await sendJSON(`${BACKEND}/push/unsubscribe`, { body: { endpoint: sub.endpoint } }).catch(() => {});
  await sub.unsubscribe();
}

/** Is this device currently subscribed? */
export async function pushActive() {
  if (!pushSupported()) return false;
  const reg = await navigator.serviceWorker.getRegistration();
  return Boolean(await reg?.pushManager.getSubscription());
}

/** Quiet hours for this device's alerts: { start, end } (hours 0–23, local) or null for none. */
export async function setQuietHours(quiet) {
  if (!pushSupported()) return false;
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  if (!sub) return false;
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
  await sendJSON(`${BACKEND}/push/prefs`, { body: { endpoint: sub.endpoint, quiet: quiet ? { ...quiet, tz } : null } });
  return true;
}
