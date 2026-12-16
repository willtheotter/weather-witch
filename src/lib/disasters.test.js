import { describe, expect, it } from 'vitest';
import { impactText, kindOf, money, summarizeEpisodes } from './disasters.js';

describe('sorting storm records', () => {
  it('puts each episode in one kind, most serious first', () => {
    expect(kindOf('Tornado, Hail, Thunderstorm Wind')).toBe('tornado');
    expect(kindOf('Flash Flood, Heavy Rain')).toBe('flood');
    expect(kindOf('Hurricane, Storm Surge/Tide')).toBe('hurricane');
    expect(kindOf('Excessive Heat')).toBe('heat');
    expect(kindOf('Winter Storm, Heavy Snow')).toBe('winter');
    expect(kindOf('Extreme Cold/Wind Chill')).toBe('winter');
    expect(kindOf('Wildfire')).toBe('fire');
    expect(kindOf('Hail')).toBe('storm');
    expect(kindOf('Rip Current')).toBe('other');
    expect(kindOf(null)).toBe('other');
  });
});

describe('summaries', () => {
  const episodes = [
    { id: 1, start: '1998-05-03', types: 'Tornado', deaths: 2, injuries: 10, damage: 5e6 },
    { id: 2, start: '2011-04-27', types: 'Tornado, Hail', deaths: 0, injuries: 3, damage: 1e8 },
    { id: 3, start: '2017-08-26', types: 'Flash Flood', deaths: 5, injuries: 0, damage: 2e9 },
    { id: 4, start: '2019-01-02', types: 'Hail', deaths: 0, injuries: 0, damage: 0 },
  ];
  const s = summarizeEpisodes(episodes);

  it('totals by kind and finds the worst of each', () => {
    expect(s.total).toBe(4);
    expect(s.since).toBe(1998);
    expect(s.byKind.tornado.count).toBe(2);
    expect(s.byKind.tornado.deaths).toBe(2);
    expect(s.byKind.tornado.worst.id).toBe(1);
    expect(s.byKind.flood.damage).toBe(2e9);
  });

  it('counts by decade', () => {
    expect(s.byDecade.map((d) => d.decade)).toEqual(['1990s', '2010s']);
    expect(s.byDecade[1]).toEqual({ decade: '2010s', tornado: 1, flood: 1, storm: 1 });
  });

  it('ranks by deaths, then injuries, then damage', () => {
    expect(s.ranked.map((e) => e.id)).toEqual([3, 1, 2, 4]);
  });

  it('returns nothing for no records', () => {
    expect(summarizeEpisodes([])).toBe(null);
    expect(summarizeEpisodes(null)).toBe(null);
  });
});

describe('wording', () => {
  it('writes money and impact plainly', () => {
    expect(money(2e9)).toBe('$2.0 billion');
    expect(money(34e6)).toBe('$34 million');
    expect(money(560000)).toBe('$560,000');
    expect(money(0)).toBe(null);
    expect(impactText({ deaths: 1, injuries: 12, damage: 4.5e6 })).toBe('1 death, 12 injuries, $4.5 million in damage');
    expect(impactText({ deaths: 0, injuries: 0, damage: 0 })).toBe('');
  });
});
