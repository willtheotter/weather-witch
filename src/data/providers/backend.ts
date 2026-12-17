// The weather-witch-api Worker (api.weatherwitch.app): routes that need a
// key, a User-Agent, a database or heavy caching (FIRMS, AirNow, NHC,
// storm history, water, push). Every call resolves to null when no Worker
// is configured, so callers can fall back gracefully.
import { BACKEND } from '../../config.js';
import { createProvider, MINUTE } from './core/provider';
import type { FetchOptions, Params } from './core/types';

export const weatherWitchApi = createProvider('weather-witch-api', { ttl: 15 * MINUTE, retries: 1 });

/** GET a Worker route, or null without a Worker. */
export function api<T = unknown>(path: string, params: Params = {}, options: FetchOptions = {}): Promise<T | null> {
  if (!BACKEND) return Promise.resolve(null);
  return weatherWitchApi.get<T>(`${BACKEND}${path}`, params, options);
}
