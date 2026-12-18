import { describe, expect, it } from 'vitest';
import { ago, cardStatus, FRESH_MS } from './sourceStatus';
import type { ProviderId, ProviderStatus } from './providers/core/types';

const NOW = Date.UTC(2026, 11, 17, 12);
const blank = (id: ProviderId): ProviderStatus => ({ id, lastSuccess: null, lastFailure: null, lastError: null });
const store = (entries: Partial<Record<ProviderId, Partial<ProviderStatus>>>) => (id: ProviderId) => ({ ...blank(id), ...entries[id] });

describe('cardStatus', () => {
  it('has no check for tiles and archives', () => {
    expect(cardStatus({ providers: [] }, store({}), NOW).state).toBe('none');
  });

  it('is unknown until a provider is tried', () => {
    expect(cardStatus({ providers: ['usgs-quakes'] }, store({}), NOW).state).toBe('unknown');
  });

  it('is working when any provider succeeded recently and last', () => {
    const s = cardStatus(
      { providers: ['open-meteo-forecast', 'open-meteo-marine'] },
      store({ 'open-meteo-forecast': { lastSuccess: NOW - 60000 }, 'open-meteo-marine': { lastFailure: NOW - 1000, lastError: 'timeout' } }),
      NOW
    );
    expect(s).toEqual({ state: 'ok', at: NOW - 60000, error: null });
  });

  it('is failing when every tried provider failed last', () => {
    const s = cardStatus(
      { providers: ['nws-alerts', 'nws-wwa'] },
      store({ 'nws-alerts': { lastSuccess: NOW - 5000, lastFailure: NOW - 1000, lastError: 'HTTP 503' } }),
      NOW
    );
    expect(s).toEqual({ state: 'down', at: NOW - 1000, error: 'HTTP 503' });
  });

  it('is stale after a day without a success', () => {
    expect(cardStatus({ providers: ['usdm'] }, store({ usdm: { lastSuccess: NOW - FRESH_MS - 1 } }), NOW).state).toBe('stale');
  });
});

describe('ago', () => {
  it('reads like speech', () => {
    expect(ago(NOW - 10_000, NOW)).toBe('just now');
    expect(ago(NOW - 60_000, NOW)).toBe('1 minute ago');
    expect(ago(NOW - 3 * 3600_000, NOW)).toBe('3 hours ago');
    expect(ago(NOW - 26 * 3600_000, NOW)).toBe('yesterday');
  });
});
