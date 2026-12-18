import { describe, expect, it } from 'vitest';
import { mapStatus } from './GLMapsSection.jsx';

describe('map status for screen readers', () => {
  it('names the layer and what state its data is in', () => {
    expect(mapStatus('rain', { radar: { frames: null } })).toBe('Rain layer. Loading radar.');
    expect(mapStatus('rain', { radar: { frames: [{}] } })).toBe('Rain layer. Use the time slider to move through the loop.');
    expect(mapStatus('wind', { wind: { error: new Error('x') } })).toBe("Wind layer. Wind couldn't load.");
    expect(mapStatus('wind', { wind: { valid: Date.UTC(2026, 11, 17, 18) } })).toMatch(/^Wind layer\. Wind for \w+ \d/);
    expect(mapStatus('drought', { terrain: true })).toBe('Drought layer. 3D terrain on.');
    expect(mapStatus('drought', { layers: ['alerts', 'drought'] })).toBe('Drought layer. Also on: Alerts.');
  });
});
