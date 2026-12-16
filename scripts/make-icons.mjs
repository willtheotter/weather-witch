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
} finally {
  rmSync(work, { recursive: true, force: true });
}
