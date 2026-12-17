import { describe, expect, it } from 'vitest';
import { addRecent, MAX_RECENT } from './recent.js';

const place = (name, latitude, longitude) => ({ name, latitude, longitude, country: 'X', extra: 'dropped' });

describe('addRecent', () => {
  it('puts the newest first and keeps only what a place needs', () => {
    const list = addRecent([place('Oslo', 59.91, 10.75)], place('Denver', 39.74, -104.98));
    expect(list.map((p) => p.name)).toEqual(['Denver', 'Oslo']);
    expect(list[0]).not.toHaveProperty('extra');
  });

  it('moves a repeat to the front instead of listing it twice', () => {
    let list = [place('Oslo', 59.91, 10.75), place('Denver', 39.74, -104.98)];
    list = addRecent(list, place('Denver', 39.7392, -104.9847));
    expect(list.map((p) => p.name)).toEqual(['Denver', 'Oslo']);
  });

  it(`keeps at most ${MAX_RECENT}`, () => {
    let list = [];
    for (let i = 0; i < 10; i++) list = addRecent(list, place(`P${i}`, i, i));
    expect(list).toHaveLength(MAX_RECENT);
    expect(list[0].name).toBe('P9');
  });

  it('survives junk from storage', () => {
    expect(addRecent('nonsense', place('Oslo', 59.91, 10.75)).map((p) => p.name)).toEqual(['Oslo']);
    expect(addRecent([null, { name: 'x' }, place('Oslo', 59.91, 10.75)], null).map((p) => p.name)).toEqual(['Oslo']);
  });
});
