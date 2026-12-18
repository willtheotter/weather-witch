import { afterEach, describe, expect, it, vi } from 'vitest';
import { getJSON } from './http.js';

describe('shared requests', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('starts afresh for a caller that arrives just after the last one gave up', async () => {
    // fetch that only settles when its signal aborts, or when told to.
    const pending = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(
        (url, { signal }) =>
          new Promise((resolve, reject) => {
            pending.push(() => resolve({ ok: true, json: async () => ({ n: pending.length }) }));
            signal.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' })));
          })
      )
    );
    const url = 'https://example.com/http-test-rejoin.json';
    // React's development double effect: subscribe, unsubscribe, subscribe in one tick.
    const first = new AbortController();
    const a = getJSON(url, {}, { signal: first.signal });
    first.abort();
    const b = getJSON(url, {}, { signal: new AbortController().signal });
    await expect(a).rejects.toMatchObject({ name: 'AbortError' });
    await vi.waitFor(() => expect(pending).toHaveLength(2));
    pending[1]();
    expect(await b).toEqual({ n: 2 });
  });

  it('shares one request among callers that overlap', async () => {
    const fetch = vi.fn(async () => ({ ok: true, json: async () => ({ ok: 1 }) }));
    vi.stubGlobal('fetch', fetch);
    const url = 'https://example.com/http-test-share.json';
    const [a, b] = await Promise.all([getJSON(url), getJSON(url)]);
    expect(a).toEqual(b);
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});
