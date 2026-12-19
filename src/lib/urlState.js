// Shareable links: place, tab, units and language live in the query string.
import { language } from '../i18n/i18n.js';

const UNITS = ['imperial', 'metric'];
/** Query parameters the Maps page owns. */
export const MAP_KEYS = ['map', 'preset', 'layers', 'pt', 't', 'fs'];

export function readUrlState(search = window.location.search) {
  const p = new URLSearchParams(search);
  const lat = Number.parseFloat(p.get('lat'));
  const lon = Number.parseFloat(p.get('lon'));
  const place =
    Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180
      ? {
          name: p.get('name') || 'Shared place',
          admin1: p.get('admin1') || undefined,
          country: p.get('country') || undefined,
          countryCode: p.get('cc') || undefined,
          latitude: lat,
          longitude: lon,
        }
      : null;
  return {
    place,
    // The app checks the tab against its own list (with aliases for old links).
    tab: p.get('tab') || null,
    units: UNITS.includes(p.get('units')) ? p.get('units') : null,
  };
}

export function writeUrlState({ place, tab, units, keep }) {
  const p = new URLSearchParams();
  // Keep sky-preview parameters (sky, time, temp, windy) while previewing.
  if (keep) {
    const old = new URLSearchParams(keep);
    for (const k of ['sky', 'time', 'temp', 'windy']) if (old.get(k)) p.set(k, old.get(k));
  }
  p.set('name', place.name);
  if (place.admin1) p.set('admin1', place.admin1);
  if (place.country) p.set('country', place.country);
  if (place.countryCode) p.set('cc', place.countryCode);
  p.set('lat', place.latitude.toFixed(4));
  p.set('lon', place.longitude.toFixed(4));
  p.set('tab', tab);
  p.set('units', units);
  if (language() !== 'en') p.set('lang', language());
  // The map's state (view, preset, layers, point, time, full screen) belongs to the Maps page; keep it there.
  if (tab === 'maps') {
    const old = new URLSearchParams(window.location.search);
    for (const k of MAP_KEYS) if (old.get(k)) p.set(k, old.get(k));
  }
  window.history.replaceState(null, '', `${window.location.pathname}?${p}`);
}
