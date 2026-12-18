import { describe, expect, it } from 'vitest';
import { ALL_LAYERS } from './layers.js';
import { PRESETS, presetById, presetIsOn, presetLayers, presetSaid } from './presets.js';

describe('map presets', () => {
  it('only name layers that exist, and focus one of their own', () => {
    const known = new Set(ALL_LAYERS.map((l) => l.id));
    for (const p of PRESETS) {
      expect(p.layers.every((id) => known.has(id)), p.id).toBe(true);
      expect(p.layers).toContain(p.focus);
      // At most one forecast grid, or normalizing would drop one.
      expect(presetLayers(p)).toHaveLength(p.layers.length);
    }
  });

  it('stays on while all its layers are, even with others added', () => {
    const storm = presetById('storm');
    expect(presetIsOn(storm, ['rain', 'alerts', 'reports', 'fronts', 'severe'])).toBe(true);
    expect(presetIsOn(storm, ['rain', 'wind', 'alerts', 'reports', 'fronts', 'severe'])).toBe(true);
    expect(presetIsOn(storm, ['rain', 'fronts'])).toBe(false);
    expect(presetIsOn(null, ['rain'])).toBe(false);
    expect(presetById('nope')).toBe(null);
  });

  it('says what it turned on', () => {
    expect(presetSaid(presetById('storm'))).toBe('Storm preset: Rain, Fronts, Alerts, Storm reports and Severe storms.');
    expect(presetSaid(presetById('temperature'))).toBe('Temperature preset: Temperature and Stations.');
  });
});
