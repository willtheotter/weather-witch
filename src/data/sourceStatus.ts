// One status for an API card, from the last fetches this browser made to the
// providers behind it (core/status.ts keeps them across visits).
import type { ApiSource } from './apiSources';
import type { ProviderId, ProviderStatus } from './providers/core/types';

export type CardState = 'ok' | 'stale' | 'down' | 'unknown' | 'none';

export interface CardStatus {
  state: CardState;
  /** Latest success or failure behind the state, ms. */
  at: number | null;
  error: string | null;
}

/** A success within this long counts as working now. */
export const FRESH_MS = 24 * 60 * 60 * 1000;

export const STATE_LABEL: Record<CardState, string> = {
  ok: 'Working',
  stale: 'Worked before',
  down: 'Failing',
  unknown: 'Not used on this device yet',
  none: 'No live check',
};

/**
 * Working if any of the card's providers succeeded recently and its latest
 * attempt didn't fail; failing if every provider that's been tried failed
 * last; tiles and preloaded archives have no check.
 */
export function cardStatus(
  source: Pick<ApiSource, 'providers'>,
  statusOf: (id: ProviderId) => ProviderStatus,
  now = Date.now()
): CardStatus {
  if (!source.providers.length) return { state: 'none', at: null, error: null };
  const all = source.providers.map(statusOf);
  const tried = all.filter((s) => s.lastSuccess || s.lastFailure);
  if (!tried.length) return { state: 'unknown', at: null, error: null };
  const failing = (s: ProviderStatus) => Boolean(s.lastFailure && (!s.lastSuccess || s.lastFailure > s.lastSuccess));
  const good = tried.filter((s) => !failing(s));
  if (!good.length) {
    const last = tried.reduce((a, s) => ((s.lastFailure ?? 0) > (a.lastFailure ?? 0) ? s : a));
    return { state: 'down', at: last.lastFailure, error: last.lastError };
  }
  const latest = Math.max(...good.map((s) => s.lastSuccess ?? 0));
  return { state: now - latest <= FRESH_MS ? 'ok' : 'stale', at: latest, error: null };
}

/** "3 minutes ago", "yesterday", "on 4 Dec". */
export function ago(ms: number, now = Date.now()): string {
  const min = Math.round((now - ms) / 60000);
  if (min < 1) return 'just now';
  if (min < 60) return `${min} minute${min === 1 ? '' : 's'} ago`;
  const h = Math.round(min / 60);
  if (h < 24) return `${h} hour${h === 1 ? '' : 's'} ago`;
  const d = Math.round(h / 24);
  if (d === 1) return 'yesterday';
  if (d < 14) return `${d} days ago`;
  return `on ${new Date(ms).toLocaleDateString([], { day: 'numeric', month: 'short' })}`;
}
