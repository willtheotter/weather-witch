import { describe, expect, it } from 'vitest';
import { focusOf, formatLayers, normalizeLayers, onlyLayer, parseLayers, timeDriver, toggleLayer } from './layerSet.js';

describe('layer set', () => {
  it('keeps known layers once, in panel order, without "Map only"', () => {
    expect(normalizeLayers(['alerts', 'rain', 'rain', 'bogus', 'none'])).toEqual(['rain', 'alerts']);
  });

  it('keeps one forecast grid, the one added last', () => {
    expect(normalizeLayers(['temperature', 'rain', 'smoke'])).toEqual(['rain', 'smoke']);
  });

  it('toggles a layer and says what happened', () => {
    expect(toggleLayer(['rain'], 'alerts')).toEqual({ layers: ['rain', 'alerts'], said: 'Alerts on.' });
    expect(toggleLayer(['rain', 'alerts'], 'rain')).toEqual({ layers: ['alerts'], said: 'Rain off.' });
    expect(toggleLayer(['rain', 'temperature'], 'smoke')).toEqual({ layers: ['rain', 'smoke'], said: 'Smoke on, replacing Temperature.' });
  });

  it('shows one layer, or none', () => {
    expect(onlyLayer('wind')).toEqual(['wind']);
    expect(onlyLayer('none')).toEqual([]);
  });

  it('round-trips through the URL', () => {
    expect(parseLayers(formatLayers(['rain', 'alerts']))).toEqual(['rain', 'alerts']);
    expect(parseLayers(formatLayers([]))).toEqual([]);
    expect(parseLayers(null)).toBe(null);
    expect(parseLayers('bogus')).toBe(null);
  });

  it('follows the layer picked last while it is on', () => {
    expect(focusOf(['rain', 'alerts'], 'rain')).toBe('rain');
    expect(focusOf(['rain', 'alerts'], 'wind')).toBe('alerts');
    expect(focusOf([], null)).toBe('none');
  });

  it('drives the time slider from the focus if animated, else the first animated layer', () => {
    expect(timeDriver(['rain', 'temperature'], 'temperature')).toBe('temperature');
    expect(timeDriver(['rain', 'alerts'], 'alerts')).toBe('rain');
    expect(timeDriver(['alerts'], 'alerts')).toBe(null);
    // Fronts step through now and forecast days 1-3; radar still leads when both are on.
    expect(timeDriver(['fronts', 'alerts'], 'alerts')).toBe('fronts');
    expect(timeDriver(['rain', 'fronts'], 'fronts')).toBe('fronts');
    expect(timeDriver(['rain', 'fronts'], 'rain')).toBe('rain');
  });
});
