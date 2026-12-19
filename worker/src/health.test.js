import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import worker from './index.js';
import { checkBudget, noteSuccess, resetHealthThrottle, sourceOf } from './health.js';
import { createD1 } from './testing/d1.js';
import { fakeKV } from './grids.test.js';

let env;
beforeEach(() => {
  env = { DB: createD1(), GRIDS: fakeKV(), ALLOWED_ORIGINS: 'https://weatherwitch.app', FIRMS_MAP_KEY: 'secret-value', ENVIRONMENT: 'preview' };
  resetHealthThrottle();
  vi.stubGlobal('caches', { default: { match: async () => undefined, put: async () => {} } });
});
afterEach(() => vi.unstubAllGlobals());

const useToday = (n) =>
  env.DB.prepare('INSERT INTO weather_om_budget (day, used) VALUES (?, ?) ON CONFLICT(day) DO UPDATE SET used = excluded.used').bind(new Date().toISOString().slice(0, 10), n).run();

describe('/api/health', () => {
  it('reports counters and last successes, never secret values', async () => {
    await useToday(1234);
    noteSuccess(env, null, 'https://api.weather.gov/alerts/active?point=1,2', Date.parse('2026-12-18T10:00:00Z'));
    const res = await worker.fetch(new Request('https://api.test/api/health'), env, { waitUntil: () => {} });
    const body = await res.json();
    expect(body.counters.openMeteo).toMatchObject({ used: 1234, limit: 10000, percent: 12.3, warning: false });
    expect(body.lastSuccess.nws).toBe('2026-12-18T10:00:00.000Z');
    expect(body.configured.firms).toBe(true);
    expect(JSON.stringify(body)).not.toContain('secret-value');
  });
});

describe('budget alert', () => {
  it('warns once a day past 80% of the free tier', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    await useToday(8100);
    expect((await checkBudget(env)).warning).toBe(true);
    await checkBudget(env);
    expect(warn).toHaveBeenCalledTimes(1);
    warn.mockRestore();
  });

  it('stays quiet below the mark', async () => {
    await useToday(7999);
    expect((await checkBudget(env)).warning).toBe(false);
  });
});

describe('sources', () => {
  it('names upstream hosts and ignores others', () => {
    expect(sourceOf('https://customer-api.open-meteo.com/v1/forecast')).toBe('open-meteo');
    expect(sourceOf('https://example.com/')).toBeNull();
  });

  it('writes a source at most once an hour', async () => {
    const put = vi.spyOn(env.GRIDS, 'put');
    noteSuccess(env, null, 'https://api.weather.gov/a', 0);
    noteSuccess(env, null, 'https://api.weather.gov/b', 30 * 60 * 1000);
    expect(put).toHaveBeenCalledTimes(1);
  });
});
