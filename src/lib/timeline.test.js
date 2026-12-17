import { describe, expect, it } from 'vitest';
import { byDecade, mergeTimeline } from './timeline.js';

describe('mergeTimeline', () => {
  it('merges sources newest first, tagging each, and drops duplicates', () => {
    const t = mergeTimeline({
      notable: [{ id: 'a', start: '2005-08-27' }],
      noaa: [{ id: 'b', start: '2017-08-25' }, { id: 'a', start: '2005-08-27' }],
      record: [{ id: 'c', start: '1977-07-01' }, { id: 'bad' }, null],
    });
    expect(t.map((e) => [e.id, e.source])).toEqual([
      ['b', 'noaa'],
      ['a', 'notable'],
      ['c', 'record'],
    ]);
  });
});

describe('byDecade', () => {
  it('groups a sorted list by decade', () => {
    const g = byDecade([{ start: '2017-01-01' }, { start: '2012-01-01' }, { start: '1999-12-31' }]);
    expect(g.map((x) => [x.decade, x.events.length])).toEqual([
      ['2010s', 2],
      ['1990s', 1],
    ]);
  });
});
