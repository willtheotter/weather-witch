import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import worker from './index.js';
import { analysisTime } from './replay.js';

const ctx = { waitUntil: () => {} };
beforeEach(() => vi.stubGlobal('caches', { default: { match: async () => undefined, put: async () => {} } }));
afterEach(() => vi.unstubAllGlobals());

describe('replay archives', () => {
  it('snaps to the 3-hourly analysis at or before a time', () => {
    expect(analysisTime('2024-02-04T19:40:00Z').toISOString()).toBe('2024-02-04T18:00:00.000Z');
  });

  it('serves an archived surface analysis in the /fronts/analysis shape', async () => {
    const asked = [];
    vi.stubGlobal('fetch', vi.fn(async (url) => {
      asked.push(String(url));
      return new Response('110 \nASUS02 KWBC 041800\nCODSUS\nVALID 020418Z\nHIGHS 1018 3431115\n$$', { headers: { 'Content-Type': 'text/plain' } });
    }));
    const res = await worker.fetch(new Request('https://api.test/fronts/archive?time=2024-02-04T19:40Z'), { ALLOWED_ORIGINS: '' }, ctx);
    const body = await res.json();
    expect(body.issuanceTime).toBe('2024-02-04T18:00:00.000Z');
    expect(body.productText).toContain('VALID 020418Z');
    expect(asked[0]).toContain('pil=CODSUS');
    expect(asked[0]).toContain('sdate=2024-02-04T18%3A00Z');
  });

  it('refuses recent times and says when fire archives are not configured', async () => {
    const recent = await worker.fetch(new Request(`https://api.test/fronts/archive?time=${new Date().toISOString()}`), {}, ctx);
    expect(recent.status).toBe(400);
    const fires = await worker.fetch(new Request('https://api.test/fires/archive?west=-119&south=33.5&east=-117.5&north=34.5&date=2025-01-07&days=3'), {}, ctx);
    expect(fires.status).toBe(503);
  });

  it('turns FIRMS archive CSV into detections', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('latitude,longitude,acq_date,acq_time,frp,satellite\n34.07,-118.54,2025-01-07,1012,85.2,N\n', { headers: { 'Content-Type': 'text/csv' } })));
    const res = await worker.fetch(new Request('https://api.test/fires/archive?west=-119&south=33.5&east=-117.5&north=34.5&date=2025-01-07&days=3'), { FIRMS_MAP_KEY: 'k' }, ctx);
    const body = await res.json();
    expect(body.detections).toEqual([{ latitude: 34.07, longitude: -118.54, date: '2025-01-07', time: '10:12', frp: 85.2, satellite: 'N' }]);
  });
});
