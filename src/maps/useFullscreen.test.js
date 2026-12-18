import { describe, expect, it } from 'vitest';
import { fullscreenElement, nativeFullscreenSupported, readFullscreenParam } from './useFullscreen.js';

describe('full screen support', () => {
  it('uses the Fullscreen API where the browser allows element full screen', () => {
    expect(nativeFullscreenSupported({ fullscreenEnabled: true })).toBe(true);
    expect(nativeFullscreenSupported({ webkitFullscreenEnabled: true })).toBe(true); // iPad Safari
  });

  it('falls back to the overlay where it does not (iPhone Safari) or there is no document', () => {
    expect(nativeFullscreenSupported({ fullscreenEnabled: false })).toBe(false);
    expect(nativeFullscreenSupported({})).toBe(false);
    expect(nativeFullscreenSupported(null)).toBe(false);
  });

  it('reads the prefixed element in Safari', () => {
    const el = {};
    expect(fullscreenElement({ webkitFullscreenElement: el })).toBe(el);
    expect(fullscreenElement({ fullscreenElement: null })).toBe(null);
  });

  it('reads &fs=1 from a shared link', () => {
    expect(readFullscreenParam('?tab=maps&fs=1')).toBe(true);
    expect(readFullscreenParam('?tab=maps')).toBe(false);
  });
});
