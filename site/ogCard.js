// Share cards: a 1200×630 image for each place and page (and each /compare
// pair), drawn as SVG here and turned into PNG by site/og.js. Pure, so it
// can be unit-tested in Node.
import { ALL_TABS } from '../src/lib/tabs.js';

export const CARD = { width: 1200, height: 630 };
const MOTTOS = Object.fromEntries(ALL_TABS.map((t) => [t.id, t.motto ?? null]));
const LABELS = Object.fromEntries(ALL_TABS.map((t) => [t.id, t.label]));

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
// Long names shrink to fit one line left of the moon (bold Fraunces runs about 0.62em per character).
const fit = (text, width, max, min = 40) => Math.max(min, Math.min(max, Math.floor(width / (0.62 * Math.max(1, text.length)))));
const clip = (s, n) => (s && s.length > n ? `${s.slice(0, n - 1)}…` : s ?? '');

/**
 * { kind: 'place', name, region, tab, line } or { kind: 'compare', a, b, line }.
 * `line` is an optional weather sentence ("68°F and clear right now").
 */
export function cardSvg(card) {
  const { width: W, height: H } = CARD;
  const tab = card.tab ?? 'now';
  const heading = card.kind === 'compare' ? `${clip(card.a, 26)} vs ${clip(card.b, 26)}` : clip(card.name, 40);
  const size = fit(heading, 820, 96);
  const kicker = card.kind === 'compare' ? 'Compare places' : [LABELS[tab] ?? 'Now', MOTTOS[tab]].filter(Boolean).join(' · ');
  const sub = card.kind === 'compare' ? 'Now, the next 24 hours and the week, side by side' : clip(card.region, 60);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <defs>
    <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#0c1430"/>
      <stop offset="1" stop-color="#26244f"/>
    </linearGradient>
  </defs>
  <rect width="${W}" height="${H}" fill="url(#sky)"/>
  <g fill="#f1ece0" opacity="0.55">
    <circle cx="980" cy="90" r="2"/><circle cx="1090" cy="170" r="1.5"/><circle cx="860" cy="60" r="1.5"/>
    <circle cx="1130" cy="60" r="2.5"/><circle cx="760" cy="130" r="1.2"/><circle cx="1040" cy="260" r="1.4"/>
  </g>
  <path d="M1040 120 a86 86 0 1 0 72 140 a70 70 0 1 1 -72 -140 z" fill="#f2d48a"/>
  <text x="80" y="110" font-family="Inter" font-size="30" fill="#aeb3cf" letter-spacing="3">${esc(kicker.toUpperCase())}</text>
  <text x="80" y="${250 + size / 2}" font-family="Fraunces" font-size="${size}" fill="#f1ece0">${esc(heading)}</text>
  <text x="80" y="${330 + size / 2}" font-family="Inter" font-size="36" fill="#aeb3cf">${esc(sub)}</text>
  ${card.line ? `<text x="80" y="480" font-family="Inter" font-size="44" fill="#f2b880">${esc(clip(card.line, 48))}</text>` : ''}
  <path d="M96 536 a20 20 0 1 0 16 34 a16 16 0 1 1 -16 -34 z" fill="#f2d48a"/>
  <text x="128" y="570" font-family="Fraunces" font-size="40" fill="#f1ece0">Weather Witch</text>
  <text x="${W - 80}" y="570" font-family="Inter" font-size="28" fill="#aeb3cf" text-anchor="end">weatherwitch.app</text>
</svg>`;
}

/** The weather sentence for a card from Open-Meteo's `current` block. */
export function weatherLine(current, unit, describe) {
  if (!current || !Number.isFinite(current.temperature_2m)) return null;
  const sky = describe ? describe(current.weather_code, current.is_day !== 0).label.toLowerCase() : null;
  return `${Math.round(current.temperature_2m)}${unit}${sky ? `, ${sky}` : ''} right now`;
}
