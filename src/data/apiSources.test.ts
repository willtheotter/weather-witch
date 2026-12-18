import { describe, expect, it } from 'vitest';
import { API_SOURCES, CATEGORY_LABEL, sourceStats } from './apiSources';
import { PROVIDER_LABEL } from './providers/core/labels';

describe('API sources', () => {
  it('has unique ids and https links', () => {
    const ids = API_SOURCES.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const s of API_SOURCES) {
      for (const url of [s.homepage, s.terms]) expect(url, s.id).toMatch(/^https:\/\//);
    }
  });

  it('gives every provider the app tracks a card, so its status dot has a home', () => {
    const covered = new Set(API_SOURCES.flatMap((s) => s.providers));
    const missing = Object.keys(PROVIDER_LABEL).filter((id) => !covered.has(id as never));
    expect(missing).toEqual([]);
  });

  it('dates every checked source and fills every category', () => {
    for (const s of API_SOURCES) if (s.checked) expect(s.checked, s.id).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    for (const c of Object.keys(CATEGORY_LABEL)) expect(API_SOURCES.some((s) => s.category === c), c).toBe(true);
  });

  it('keeps keyed sources behind the Worker', () => {
    for (const s of API_SOURCES.filter((x) => x.key === 'secret')) expect(s.route, s.id).toBe('worker');
  });

  it('counts sources by route', () => {
    const st = sourceStats();
    expect(st.browser + st.worker + st.tiles + st.database).toBe(st.total);
    expect(st.keyed).toBe(2);
  });
});
