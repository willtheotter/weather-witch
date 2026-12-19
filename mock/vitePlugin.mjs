// Vite plugin for mock data mode (VITE_DATA_MODE=mock, the default for
// `npm run dev`). The browser's fetch (src/mock/install.js) asks this
// middleware for every data request; it answers with a recorded response from
// mock/recorded/, made current by mock/match.mjs. In record mode
// (VITE_DATA_MODE=record) the browser sends live responses here to be saved.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { pickRecording, present, signature } from './match.mjs';

const here = dirname(fileURLToPath(import.meta.url));
export const RECORDED = join(here, 'recorded');
const INDEX = join(RECORDED, 'index.json');

export function loadIndex() {
  try {
    return JSON.parse(readFileSync(INDEX, 'utf8'));
  } catch {
    return [];
  }
}

const fileFor = (sig) => `${createHash('sha1').update(sig).digest('hex').slice(0, 12)}.json`;

/** Answers `url` from the recordings: `{ status, body }`. */
export function answer(url, index = loadIndex(), now = new Date()) {
  const entry = pickRecording(url, index);
  if (!entry) return { status: 503, body: { error: `No mock recording for ${new URL(url).hostname}${new URL(url).pathname}` }, entry: null };
  if (entry.binary) return { status: entry.status ?? 200, bytes: readFileSync(join(RECORDED, entry.file)), entry };
  const raw = JSON.parse(readFileSync(join(RECORDED, entry.file), 'utf8'));
  return { status: entry.status ?? 200, body: present(entry, raw, url, now), entry };
}

function record({ url, status, body, base64 }) {
  const sig = signature(url);
  const index = loadIndex();
  if (index.some((e) => e.signature === sig)) return false;
  mkdirSync(RECORDED, { recursive: true });
  const binary = typeof base64 === 'string';
  const file = fileFor(sig).replace(/\.json$/, binary ? '.bin' : '.json');
  writeFileSync(join(RECORDED, file), binary ? Buffer.from(base64, 'base64') : JSON.stringify(body));
  index.push({ signature: sig, url, status, file, recordedAt: new Date().toISOString(), ...(binary ? { binary: true } : {}) });
  index.sort((a, b) => a.signature.localeCompare(b.signature));
  writeFileSync(INDEX, `${JSON.stringify(index, null, 1)}\n`);
  return true;
}

const readBody = (req) =>
  new Promise((resolve, reject) => {
    let data = '';
    req.on('data', (c) => (data += c));
    req.on('end', () => resolve(data));
    req.on('error', reject);
  });

function middleware(req, res, next) {
  if (!req.url?.startsWith('/__mock/')) return next();
  const send = (status, body) => {
    res.statusCode = status;
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Cache-Control', 'no-store');
    res.end(JSON.stringify(body));
  };
  const u = new URL(req.url, 'http://localhost');
  if (u.pathname === '/__mock/fetch') {
    const target = u.searchParams.get('url');
    if (!target) return send(400, { error: 'url is required' });
    try {
      const { status, body, bytes, entry } = answer(target);
      if (!entry) console.warn(`[mock] no recording for ${target}`);
      if (bytes) {
        res.statusCode = status;
        res.setHeader('Content-Type', 'application/octet-stream');
        res.setHeader('Cache-Control', 'no-store');
        return res.end(bytes);
      }
      return send(status, body);
    } catch (err) {
      return send(500, { error: String(err) });
    }
  }
  if (u.pathname === '/__mock/record' && req.method === 'POST') {
    readBody(req)
      .then((raw) => send(200, { saved: record(JSON.parse(raw)) }))
      .catch((err) => send(500, { error: String(err) }));
    return undefined;
  }
  return send(404, { error: 'unknown mock route' });
}

/** Serves recordings in `vite` dev and `vite preview` (the latter for end-to-end tests). */
export default function mockData() {
  return {
    name: 'weather-witch-mock-data',
    configureServer(server) {
      if (!existsSync(RECORDED)) mkdirSync(RECORDED, { recursive: true });
      server.middlewares.use(middleware);
    },
    configurePreviewServer(server) {
      server.middlewares.use(middleware);
    },
  };
}
