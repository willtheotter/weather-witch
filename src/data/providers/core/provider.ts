// One factory every adapter uses: shared timeouts, retries, in-flight
// de-duplication and TTL caching (from src/api/http.js), plus status
// reporting for the APIs & Data page. Errors still throw, so callers decide
// how to show them; `settle()` turns a call into a value that never throws.
import { getJSONEntry } from '../../../api/http.js';
import { friendlyError } from '../../../api/errors.js';
import { recordFailure, recordSuccess } from './status';
import { SAVED_COPY } from './notices';
import type { FetchOptions, Params, ProviderId, ProviderPolicy, Settled } from './types';

export const MINUTE = 60 * 1000;
export const HOUR = 60 * MINUTE;
export const DAY = 24 * HOUR;

export interface Provider {
  id: ProviderId;
  policy: ProviderPolicy;
  /** GET JSON from `url` with `params`, using this provider's policy unless overridden. */
  get<T = unknown>(url: string | URL, params?: Params, options?: FetchOptions): Promise<T>;
}

const isAbort = (err: unknown) => (err as { name?: string })?.name === 'AbortError';

export function createProvider(id: ProviderId, policy: ProviderPolicy): Provider {
  return {
    id,
    policy,
    async get<T>(url: string | URL, params: Params = {}, { optional = false, ...options }: FetchOptions = {}) {
      try {
        const entry = (await getJSONEntry(url, params, {
          retries: 2,
          timeout: 20000,
          ...policy,
          ...options,
        })) as { data: T; time: number; stale: boolean };
        if (entry.stale) recordFailure(id, SAVED_COPY);
        else recordSuccess(id, entry.time);
        return entry.data;
      } catch (err) {
        if (!isAbort(err) && !optional) recordFailure(id, friendlyError(err));
        throw err;
      }
    },
  };
}

/** Runs `fn` and returns `{ ok, data }` or `{ ok: false, error }` instead of throwing. Aborts still throw. */
export async function settle<T>(fn: () => Promise<T>): Promise<Settled<T>> {
  try {
    return { ok: true, data: await fn() };
  } catch (err) {
    if (isAbort(err)) throw err;
    return { ok: false, error: friendlyError(err) };
  }
}

/** Rounds coordinates so nearby lookups share one cached response (~1 km). */
export const roundCoord = (n: number, digits = 2) => Math.round(n * 10 ** digits) / 10 ** digits;
