import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readMapLink, writeMapLink, writeMapMoment } from './useMapLink.js';

// Just enough of window.location and history for the link helpers.
function fakeWindow() {
  let url = new URL('https://weatherwitch.app/');
  return {
    get location() {
      return { href: url.href, search: url.search };
    },
    history: { state: null, replaceState: (_s, _t, next) => (url = new URL(next, url)) },
  };
}
const at = (search) => window.history.replaceState(null, '', `/${search}`);
beforeEach(() => vi.stubGlobal('window', fakeWindow()));

describe('map link', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('reads old single-layer links unchanged', () => {
    at('?map=rain~standard~34.052~-118.244~6');
    expect(readMapLink()).toEqual({ layer: 'rain', style: 'standard', lat: 34.052, lon: -118.244, zoom: 6 });
  });

  it('opens a preset from ?preset= alone, with its layers and focus', () => {
    at('?tab=maps&preset=storm');
    expect(readMapLink()).toEqual({ preset: 'storm', layers: ['rain', 'fronts', 'alerts', 'reports', 'severe'], layer: 'rain' });
  });

  it('applies a preset alongside a view, but an explicit layer list wins', () => {
    at('?map=rain~dark~40~-95~4&preset=storm');
    expect(readMapLink()).toMatchObject({ layer: 'rain', preset: 'storm', layers: ['rain', 'fronts', 'alerts', 'reports', 'severe'] });
    at('?map=rain~dark~40~-95~4&preset=storm&layers=rain,wind,fronts,alerts');
    expect(readMapLink().layers).toEqual(['rain', 'wind', 'fronts', 'alerts']);
  });

  it('ignores unknown presets', () => {
    at('?preset=volcano');
    expect(readMapLink()).toBe(null);
  });

  it('writes the preset while it is on and drops it when it is not', () => {
    at('?tab=maps');
    const view = { layer: 'rain', style: 'standard', lat: 40, lon: -95, zoom: 4 };
    writeMapLink({ ...view, layers: ['rain', 'fronts', 'alerts'], preset: 'storm' });
    expect(new URLSearchParams(window.location.search).get('preset')).toBe('storm');
    writeMapLink({ ...view, layers: ['rain'], preset: null });
    const params = new URLSearchParams(window.location.search);
    expect(params.get('preset')).toBe(null);
    expect(params.get('layers')).toBe(null);
    expect(params.get('tab')).toBe('maps');
  });

  it('reads and writes the charted point and the slider time', () => {
    at('?map=rain~standard~41~-96~6&pt=41.257~-95.935&t=1797606000');
    expect(readMapLink()).toMatchObject({ layer: 'rain', pt: { lat: 41.257, lon: -95.935 }, t: 1797606000 });
    writeMapMoment({ pt: { lat: 40.1234, lon: -100.5 }, t: null });
    const params = new URLSearchParams(window.location.search);
    expect(params.get('pt')).toBe('40.123~-100.500');
    expect(params.has('t')).toBe(false);
    expect(params.get('map')).toBe('rain~standard~41~-96~6');
  });

  it('ignores a malformed point', () => {
    at('?map=rain~standard~41~-96~6&pt=abc&t=-5');
    const link = readMapLink();
    expect(link.pt).toBeUndefined();
    expect(link.t).toBeUndefined();
  });
});
