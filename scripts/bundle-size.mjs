// Gzipped size of what the first page load downloads: the entry script, every
// chunk it statically imports (followed recursively) and the CSS linked from
// index.html. Lazy chunks (dynamic import()) are not counted.
//
//   npm run build && node scripts/bundle-size.mjs [--max=105]
import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { join } from 'node:path';

const DIST = 'dist';
const html = readFileSync(join(DIST, 'index.html'), 'utf8');
const refs = [...html.matchAll(/(?:src|href)="\/(assets\/[^"]+\.(?:js|css))"/g)].map((m) => m[1]);

const seen = new Set();
const queue = [...refs];
while (queue.length) {
  const file = queue.shift();
  if (seen.has(file)) continue;
  seen.add(file);
  if (!file.endsWith('.js')) continue;
  const code = readFileSync(join(DIST, file), 'utf8');
  // Static imports only: `import ... from "./x.js"` and `import "./x.js"`.
  for (const m of code.matchAll(/(?:^|[;\n}])\s*import\s*(?:[^'"()]*?from\s*)?["']\.\/([^"']+\.js)["']/g)) {
    queue.push(`assets/${m[1]}`);
  }
}

let total = 0;
const rows = [...seen].map((file) => {
  const size = gzipSync(readFileSync(join(DIST, file))).length;
  total += size;
  return [file, size];
});
rows.sort((a, b) => b[1] - a[1]);
for (const [file, size] of rows) console.log(`${(size / 1024).toFixed(2).padStart(8)} kB  ${file}`);
console.log(`${(total / 1024).toFixed(2).padStart(8)} kB  first page total (gzip)`);

const max = Number(process.argv.find((a) => a.startsWith('--max='))?.slice(6));
if (max && total / 1024 > max) {
  console.error(`Over budget: ${(total / 1024).toFixed(2)} kB > ${max} kB`);
  process.exit(1);
}
