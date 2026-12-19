// What a shared link should say in a preview (Slack, iMessage, social
// sites). Link-preview bots don't run JavaScript, so the site Worker writes
// these into the page before it's sent.
import { readUrlState } from '../src/lib/urlState.js';
import { normalizeTab } from '../src/lib/tabs.js';
import { pageMeta } from '../src/lib/pageMeta.js';
import { parsePlaceParam, placeParam } from '../src/compare/compareUrl.js';

const ORIGIN = 'https://weatherwitch.app';
// Place names never contain <, > or quotes. HTMLRewriter escapes what it
// writes anyway, but dropping them keeps sloppy link scrapers safe too.
const clip = (s, n) => {
  if (!s) return s;
  const clean = s.replace(/[<>"]/g, '').trim();
  return clean.length > n ? `${clean.slice(0, n - 1)}…` : clean;
};

/**
 * Title, description and canonical URL for a link to a place, or null when
 * the link names no place (the page's own defaults then stand).
 */
export function previewFor(url) {
  if (url.pathname.replace(/\/+$/, '') === '/compare') return comparePreview(url);
  const state = readUrlState(url.search);
  if (!state.place) return null;
  const place = {
    ...state.place,
    name: clip(state.place.name, 80),
    admin1: clip(state.place.admin1, 60),
    country: clip(state.place.country, 60),
  };
  const tab = normalizeTab(state.tab ?? 'now');
  const { title, description } = pageMeta({ place, tab, tempUnit: '' });

  // Rebuilt from the parsed values, never echoed, so the preview URL only
  // ever carries the parameters the app understands.
  const p = new URLSearchParams();
  p.set('name', place.name);
  if (place.admin1) p.set('admin1', place.admin1);
  if (place.country) p.set('country', place.country);
  if (place.countryCode) p.set('cc', clip(place.countryCode, 3));
  p.set('lat', place.latitude.toFixed(4));
  p.set('lon', place.longitude.toFixed(4));
  p.set('tab', tab);
  if (state.units) p.set('units', state.units);

  // The share card comes from whichever host served the page (production or preview).
  const card = new URLSearchParams({ name: place.name, region: [place.admin1, place.country].filter(Boolean).join(', '), tab, lat: place.latitude.toFixed(2), lon: place.longitude.toFixed(2) });
  if (state.units) card.set('units', state.units);
  return {
    title,
    description,
    url: `${ORIGIN}/?${p}`,
    image: `${url.origin}/og/card.png?${card}`,
    imageAlt: `${place.name}: ${title.split(' · ')[0]} on Weather Witch`,
  };
}

/** /compare?a=…&b=…: only coordinates make a preview (no lookups for bots). */
function comparePreview(url) {
  const a = parsePlaceParam(url.searchParams.get('a'));
  const b = parsePlaceParam(url.searchParams.get('b'));
  if (!a || !b || a.query || b.query) return null;
  a.name = clip(a.name, 60);
  b.name = clip(b.name, 60);
  const p = new URLSearchParams({ a: placeParam(a), b: placeParam(b) });
  const units = url.searchParams.get('units');
  if (units === 'metric' || units === 'imperial') p.set('units', units);
  return {
    title: `${a.name} vs ${b.name} — Weather Witch`,
    description: `${a.name} and ${b.name} side by side: conditions now, the next 24 hours and the week.`,
    url: `${ORIGIN}/compare?${p}`,
    image: `${url.origin}/og/card.png?${new URLSearchParams({ a: a.name, b: b.name })}`,
    imageAlt: `${a.name} compared with ${b.name} on Weather Witch`,
  };
}
