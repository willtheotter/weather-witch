// Approximate moon phase from a known new moon (2000-01-06 18:14 UTC).
const SYNODIC_DAYS = 29.53058867;
const KNOWN_NEW_MOON = Date.UTC(2000, 0, 6, 18, 14);

const PHASES = [
  ['New moon', '🌑'],
  ['Waxing crescent', '🌒'],
  ['First quarter', '🌓'],
  ['Waxing gibbous', '🌔'],
  ['Full moon', '🌕'],
  ['Waning gibbous', '🌖'],
  ['Last quarter', '🌗'],
  ['Waning crescent', '🌘'],
];

export function moonPhase(date = new Date()) {
  const days = (date.getTime() - KNOWN_NEW_MOON) / 86400000;
  const fraction = (((days / SYNODIC_DAYS) % 1) + 1) % 1;
  const [label, glyph] = PHASES[Math.round(fraction * 8) % 8];
  const illumination = Math.round(((1 - Math.cos(2 * Math.PI * fraction)) / 2) * 100);
  return { label, glyph, illumination, fraction, waxing: fraction < 0.5 };
}
