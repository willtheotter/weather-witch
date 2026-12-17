// Last good fetch and last failure for each provider. Kept in localStorage so
// the APIs & Data page can show a status dot even for sources this visit
// hasn't touched yet.
import type { ProviderId, ProviderStatus } from './types';

const KEY = 'ww-provider-status';
type Store = Partial<Record<ProviderId, ProviderStatus>>;
type Listener = (store: Store) => void;

let store: Store = load();
const listeners = new Set<Listener>();

function load(): Store {
  try {
    return JSON.parse(globalThis.localStorage?.getItem(KEY) ?? '{}') as Store;
  } catch {
    return {};
  }
}

function save() {
  try {
    globalThis.localStorage?.setItem(KEY, JSON.stringify(store));
  } catch {
    // Storage blocked or full: the in-memory copy still works.
  }
  for (const fn of listeners) fn(store);
}

const blank = (id: ProviderId): ProviderStatus => ({ id, lastSuccess: null, lastFailure: null, lastError: null });

export function recordSuccess(id: ProviderId, time: number) {
  const prev = store[id] ?? blank(id);
  // A cached response doesn't move the clock back.
  if (prev.lastSuccess && prev.lastSuccess >= time) return;
  store = { ...store, [id]: { ...prev, lastSuccess: time } };
  save();
}

export function recordFailure(id: ProviderId, error: string, time = Date.now()) {
  const prev = store[id] ?? blank(id);
  store = { ...store, [id]: { ...prev, lastFailure: time, lastError: error } };
  save();
}

export const getStatus = (id: ProviderId): ProviderStatus => store[id] ?? blank(id);
export const getAllStatus = (): Store => store;

export function subscribeStatus(fn: Listener): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** 'ok' if the last fetch succeeded within `freshFor` ms, 'stale' if older, 'down' if the latest attempt failed. */
export function health(s: ProviderStatus, freshFor: number, now = Date.now()): 'ok' | 'stale' | 'down' | 'unknown' {
  if (s.lastFailure && (!s.lastSuccess || s.lastFailure > s.lastSuccess)) return 'down';
  if (!s.lastSuccess) return 'unknown';
  return now - s.lastSuccess <= freshFor ? 'ok' : 'stale';
}

/** For tests. */
export function resetStatus() {
  store = {};
  save();
}
