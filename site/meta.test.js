import { describe, expect, it } from 'vitest';
import { previewFor } from './meta.js';

const link = (q) => new URL(`https://weatherwitch.app/?${q}`);

describe('previewFor', () => {
  it('names the place and page', () => {
    const m = previewFor(link('name=Denver&admin1=Colorado&country=United+States&cc=US&lat=39.7392&lon=-104.9847&tab=forecast&units=metric'));
    expect(m.title).toBe('Future · Denver, Colorado — Weather Witch');
    expect(m.description).toContain('Denver, Colorado');
    expect(m.url).toBe('https://weatherwitch.app/?name=Denver&admin1=Colorado&country=United+States&cc=US&lat=39.7392&lon=-104.9847&tab=forecast&units=metric');
  });

  it('uses the Now title for the default tab and old tab names', () => {
    expect(previewFor(link('name=Oslo&lat=59.91&lon=10.75')).title).toBe('Now · Oslo — Weather Witch');
    expect(previewFor(link('name=Oslo&lat=59.91&lon=10.75&tab=fire')).title).toBe('Disasters · Oslo — Weather Witch');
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
    expect(m.title).toBe('Now · /titlescriptBad — Weather Witch');
    expect(m.url).not.toMatch(/%3C|%3E|%22/);
  });

  it('points at a share card for the place and page', () => {
    const m = previewFor(link('name=Denver&admin1=Colorado&country=United+States&lat=39.7392&lon=-104.9847&tab=forecast'));
    const card = new URL(m.image);
    expect(card.origin + card.pathname).toBe('https://weatherwitch.app/og/card.png');
    expect(card.searchParams.get('name')).toBe('Denver');
    expect(card.searchParams.get('tab')).toBe('forecast');
    expect(card.searchParams.get('region')).toBe('Colorado, United States');
    expect(m.imageAlt).toBe('Denver: Future on Weather Witch');
  });

  it('uses the host that served the page for the card (preview deploys)', () => {
    const m = previewFor(new URL('https://weather-witch-preview.example.workers.dev/?name=Oslo&lat=59.91&lon=10.75'));
    expect(m.image.startsWith('https://weather-witch-preview.example.workers.dev/og/card.png?')).toBe(true);
    expect(m.url.startsWith('https://weatherwitch.app/')).toBe(true);
  });

  it('previews /compare links with coordinates', () => {
    const m = previewFor(new URL('https://weatherwitch.app/compare?a=34.05,-118.24,Los+Angeles&b=39.74,-104.99,Denver&utm=x'));
    expect(m.title).toBe('Los Angeles vs Denver — Weather Witch');
    expect(m.url).toBe('https://weatherwitch.app/compare?a=34.0500%2C-118.2400%2CLos+Angeles&b=39.7400%2C-104.9900%2CDenver');
    expect(new URL(m.image).searchParams.get('a')).toBe('Los Angeles');
    expect(previewFor(new URL('https://weatherwitch.app/compare?a=Denver&b=Paris'))).toBeNull();
  });
});
