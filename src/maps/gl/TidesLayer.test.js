import { describe, expect, it } from 'vitest';
import { tideLines, tidyName } from './TidesLayer.jsx';

describe('tides layer text', () => {
  it('tidies all-caps station names, keeping short codes', () => {
    expect(tidyName('SAN FRANCISCO (Golden Gate)')).toBe('San Francisco (Golden Gate)');
    expect(tidyName('PORT OF NY')).toBe('Port Of NY');
    expect(tidyName('Sandy Hook')).toBe('Sandy Hook');
  });

  it('says whether the tide is rising and lists what is next', () => {
    const t = (h, high) => ({ time: Date.parse(`2026-12-18T${h}:00:00Z`), height: high ? 5.61 : 1.28, high });
    const lines = tideLines({ last: t('06', true), next: [t('12', false), t('19', true)] }, 'imperial');
    expect(lines[0]).toBe('Tide falling now.');
    expect(lines[1]).toMatch(/^Low .*: 1\.3 ft$/);
    expect(tideLines({ last: null, next: [] }, 'metric')).toEqual(['No predictions ahead.']);
  });
});
