// Adds recordings from files on disk (no network): `node mock/seed.mjs <url> <file.json>`.
// Used for routes a recording tour didn't reach, seeded from the adapters'
// test fixtures (src/data/providers/__fixtures__/).
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { signature } from './match.mjs';
import { RECORDED, loadIndex } from './vitePlugin.mjs';

const [url, file] = process.argv.slice(2);
if (!url || !file) throw new Error('usage: node mock/seed.mjs <url> <file.json>');
const sig = signature(url);
const index = loadIndex().filter((e) => e.signature !== sig);
const name = `${createHash('sha1').update(sig).digest('hex').slice(0, 12)}.json`;
writeFileSync(join(RECORDED, name), JSON.stringify(JSON.parse(readFileSync(file, 'utf8'))));
index.push({ signature: sig, url, status: 200, file: name, recordedAt: new Date().toISOString() });
index.sort((a, b) => a.signature.localeCompare(b.signature));
writeFileSync(join(RECORDED, 'index.json'), `${JSON.stringify(index, null, 1)}\n`);
console.log('seeded', sig);
