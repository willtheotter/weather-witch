// Turns the site's own woff2 fonts into TTF for the share-card renderer
// (resvg reads TrueType/OpenType, not woff2). Run after updating the fonts:
// `node scripts/og-fonts.mjs`. Output: site/fonts/*.ttf (committed).
import { readFileSync, writeFileSync } from 'node:fs';
import { decompress } from 'wawoff2';

for (const [from, to] of [
  ['public/fonts/inter-5.3.2-latin.woff2', 'site/fonts/inter.ttf'],
  ['public/fonts/fraunces-5.3.2-latin.woff2', 'site/fonts/fraunces.ttf'],
]) {
  const ttf = await decompress(readFileSync(from));
  writeFileSync(to, ttf);
  console.log(to, ttf.length, 'bytes');
}
