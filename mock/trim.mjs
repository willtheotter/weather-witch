// Keeps recordings small enough for git: long feature lists are cut to their
// first 250 items (plenty to draw a map or a chart in mock mode).
// Run: node mock/trim.mjs
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { RECORDED } from './vitePlugin.mjs';

const MAX = 250;
const cut = (v) => {
  if (Array.isArray(v)) return v.length > MAX && typeof v[0] === 'object' ? v.slice(0, MAX).map(cut) : v.map(cut);
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, cut(x)]));
  return v;
};
for (const file of readdirSync(RECORDED)) {
  if (!file.endsWith('.json') || file === 'index.json') continue;
  const path = join(RECORDED, file);
  if (statSync(path).size < 150_000) continue;
  const before = statSync(path).size;
  writeFileSync(path, JSON.stringify(cut(JSON.parse(readFileSync(path, 'utf8')))));
  console.log(file, `${(before / 1024) | 0} → ${(statSync(path).size / 1024) | 0} KB`);
}
