import { describe, expect, it } from 'vitest';
import { previewFor } from './meta.js';

const link = (q) => new URL(`https://weatherwitch.app/?${q}`);

describe('previewFor', () => {
  it('names the place and page', () => {
    const m = previewFor(link('name=Denver&admin1=Colorado&country=United+States&cc=US&lat=39.7392&lon=-104.9847&tab=forecast&units=metric'));
    expect(m.title).toBe('Forecast for Denver, Colorado · Weather Witch');
    expect(m.description).toContain('Denver, Colorado');
    expect(m.url).toBe('https://weatherwitch.app/?name=Denver&admin1=Colorado&country=United+States&cc=US&lat=39.7392&lon=-104.9847&tab=forecast&units=metric');
  });

  it('uses the Present title for the default tab and old tab names', () => {
    expect(previewFor(link('name=Oslo&lat=59.91&lon=10.75')).title).toBe('Oslo weather · Weather Witch');
    expect(previewFor(link('name=Oslo&lat=59.91&lon=10.75&tab=fire')).title).toBe('Natural hazards near Oslo · Weather Witch');
  });

  it('leaves links without a place alone', () => {
    expect(previewFor(link(''))).toBeNull();
    expect(previewFor(link('name=Nowhere&lat=999&lon=0'))).toBeNull();
  });

  it('keeps only parameters the app understands, and clips long names', () => {
    const m = previewFor(link(`name=${'A'.repeat(200)}&lat=1&lon=2&tab=now&utm_source=x&sky=storm`));
    expect(m.title.length).toBeLessThan(120);
    expect(m.url).not.toContain('utm_source');
    expect(m.url).not.toContain('sky=');
  });

  it('drops markup characters from names', () => {
    const m = previewFor(link('name=%3C%2Ftitle%3E%3Cscript%3EBad%22&lat=1&lon=2'));
    expect(m.title).toBe('/titlescriptBad weather · Weather Witch');
    expect(m.url).not.toMatch(/%3C|%3E|%22/);
  });
});
