import { describe, expect, it } from 'vitest';
import { friendlyError } from './errors.js';

describe('friendlyError', () => {
  it('prefers the reason our Worker gave', () => {
    const err = Object.assign(new Error('api.weatherwitch.app responded with 503'), { status: 503, reason: 'Map grids are paused for a while so forecasts keep working' });
    expect(friendlyError(err)).toBe('map grids are paused for a while so forecasts keep working');
  });
  it('turns status codes into plain words', () => {
    expect(friendlyError(new Error('x.test responded with 503'))).toMatch(/having trouble/);
    expect(friendlyError(new Error('x.test responded with 429'))).toMatch(/too many requests/);
  });
});
