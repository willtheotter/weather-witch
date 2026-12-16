// Renders the PNG app icons from public/icon.svg with headless Chrome.
// Run after changing the icon:   node scripts/make-icons.mjs
// (Set CHROME=/path/to/chrome if Chrome isn't in the usual macOS place.)
//
//  icon-192.png, icon-512.png   the rounded icon as drawn ("any" purpose)
//  icon-maskable-512.png        full-bleed background, artwork scaled into
//                               the central safe zone (radius 40% of size),
//                               so Android can crop it to any shape
//  apple-touch-icon.png         180px, full-bleed (iOS rounds the corners and
//                               would turn transparent ones black)
//  og-image.png                 1200×630 link-preview image (Open Graph)
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const PUBLIC = new URL('../public/', import.meta.url).pathname;
const source = readFileSync(join(PUBLIC, 'icon.svg'), 'utf8');

const background = source.match(/<rect[^>]*fill="([^"]+)"/)[1];
const artwork = source.replace(/^[\s\S]*?<rect[^>]*\/>/, '').replace(/<\/svg>\s*$/, '');

// The moon reaches about 214px from the centre; the safe zone is 205px.
const fullBleed = (scale) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" fill="${background}"/>` +
  `<g transform="translate(256 256) scale(${scale}) translate(-256 -256)">${artwork}</g></svg>`;

const icons = [
  { file: 'icon-192.png', size: 192, svg: source },
  { file: 'icon-512.png', size: 512, svg: source },
  { file: 'icon-maskable-512.png', size: 512, svg: fullBleed(0.8) },
  { file: 'apple-touch-icon.png', size: 180, svg: fullBleed(1) },
];

// The link-preview card: the moon, the wordmark and a line about the app,
// on the night sky. Fonts come from Google Fonts, as on the site.
const stars = [[140, 90, 2], [1040, 70, 3], [980, 520, 2], [620, 60, 2], [1120, 300, 2], [520, 560, 1.5], [80, 480, 2], [760, 540, 1.5]]
  .map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#ece4cf" opacity="0.8"/>`)
  .join('');
const ogPage = `<!doctype html>
<link href="https://fonts.googleapis.com/css2?family=IM+Fell+English&family=Atkinson+Hyperlegible&display=block" rel="stylesheet">
<style>
  html, body { margin: 0; width: 1200px; height: 630px; overflow: hidden; }
  body { position: relative; background: radial-gradient(900px 600px at 80% -10%, #3a3270, transparent 60%), linear-gradient(160deg, #211d3d, #15122a); color: #ece4cf; }
  .sky { position: absolute; inset: 0; }
  .moon { position: absolute; left: 90px; top: 135px; width: 360px; height: 360px; }
  .words { position: absolute; left: 500px; right: 80px; top: 50%; transform: translateY(-50%); }
  h1 { margin: 0; font: 400 104px/1 'IM Fell English', Georgia, serif; letter-spacing: 0.01em; }
  p { margin: 28px 0 0; font: 400 34px/1.35 'Atkinson Hyperlegible', system-ui, sans-serif; color: #c9c1e6; }
  .url { margin-top: 36px; font-size: 26px; color: #f0b356; letter-spacing: 0.04em; }
</style>
<svg class="sky" viewBox="0 0 1200 630">${stars}</svg>
<svg class="moon" viewBox="0 0 512 512">${artwork}</svg>
<div class="words"><h1>Weather Witch</h1><p>Forecasts, maps, alerts and weather history for anywhere.</p><p class="url">weatherwitch.app</p></div>`;

const work = mkdtempSync(join(tmpdir(), 'ww-icons-'));
try {
  for (const { file, size, svg } of icons) {
    const page = join(work, `${file}.html`);
    writeFileSync(
      page,
      `<!doctype html><style>html,body{margin:0;background:transparent}svg{display:block;width:${size}px;height:${size}px}</style>${svg}`
    );
    execFileSync(CHROME, [
      '--headless',
      '--disable-gpu',
      '--hide-scrollbars',
      '--force-device-scale-factor=1',
      '--default-background-color=00000000',
      `--window-size=${size},${size}`,
      `--screenshot=${join(PUBLIC, file)}`,
      `file://${page}`,
    ], { stdio: 'ignore' });
    console.log(`✔ public/${file} (${size}×${size})`);
  }

  const og = join(work, 'og.html');
  writeFileSync(og, ogPage);
  execFileSync(CHROME, [
    '--headless',
    '--disable-gpu',
    '--hide-scrollbars',
    '--force-device-scale-factor=1',
    '--virtual-time-budget=8000', // let the web fonts load
    '--window-size=1200,630',
    `--screenshot=${join(PUBLIC, 'og-image.png')}`,
    `file://${og}`,
  ], { stdio: 'ignore' });
  console.log('✔ public/og-image.png (1200×630)');
} finally {
  rmSync(work, { recursive: true, force: true });
}
