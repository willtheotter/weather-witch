import { describe, expect, it } from 'vitest';
import { listWords, SAVED_COPY, sourceNotices } from './notices';
import type { ProviderStatus } from './types';

const s = (id: ProviderStatus['id'], lastSuccess: number | null, lastFailure: number | null, lastError: string | null = 'it timed out'): ProviderStatus => ({
  id,
  lastSuccess,
  lastFailure,
  lastError,
});

describe('source notices', () => {
  it('lists sources whose latest attempt this visit failed', () => {
    const store = {
      'usgs-quakes': s('usgs-quakes', 100, 200),
      'noaa-tides': s('noaa-tides', 300, 200), // recovered
      usdm: s('usdm', null, 50), // failed on an earlier visit
      'open-meteo-forecast': s('open-meteo-forecast', 100, 150, SAVED_COPY),
    };
    expect(sourceNotices(store, 100)).toEqual([
      { id: 'usgs-quakes', label: 'earthquakes', kind: 'failed' },
      { id: 'open-meteo-forecast', label: 'the forecast', kind: 'saved' },
    ]);
  });

  it('hides a dismissed failure until the source fails again', () => {
    const store = { 'usgs-quakes': s('usgs-quakes', null, 200) };
    expect(sourceNotices(store, 0, { 'usgs-quakes': 200 })).toEqual([]);
    expect(sourceNotices({ 'usgs-quakes': s('usgs-quakes', null, 260) }, 0, { 'usgs-quakes': 200 })).toHaveLength(1);
  });

  it('mentions a shared label once', () => {
    const store = { 'iem-radar': s('iem-radar', null, 10), rainviewer: s('rainviewer', null, 20) };
    expect(sourceNotices(store, 0).map((n) => n.label)).toEqual(['radar']);
  });

  it('joins words the way people write them', () => {
    expect(listWords(['tides'])).toBe('tides');
    expect(listWords(['tides', 'radar'])).toBe('tides and radar');
    expect(listWords(['a', 'b', 'c'])).toBe('a, b and c');
  });
});
