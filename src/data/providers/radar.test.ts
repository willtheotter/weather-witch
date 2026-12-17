import { afterEach, describe, expect, it, vi } from 'vitest';
import { freshImport, stubFetch } from './__fixtures__/stub';
import { hrrrFrames, nexradFrames } from './radar';

type Mod = typeof import('./radar');
afterEach(() => vi.unstubAllGlobals());

describe('radar adapter', () => {
  it('builds the 55-minute NEXRAD loop, oldest first', () => {
    const frames = nexradFrames('2026-12-17T16:05:00Z');
    expect(frames).toHaveLength(12);
    expect(frames[0].url).toContain('/nexrad-n0q-900913-m55m/{z}/{x}/{y}.png');
    expect(frames[10].url).toContain('-m05m/');
    expect(frames[11]).toMatchObject({ kind: 'now', time: Date.parse('2026-12-17T16:05:00Z') / 1000 });
    expect(frames[11].url).toMatch(/nexrad-n0q-900913\/\{z\}/);
  });

  it('counts HRRR forecast minutes from the model run, not from now', () => {
    const now = Date.parse('2026-12-17T16:05:00Z') / 1000;
    const frames = hrrrFrames('2026-12-17T10:00:00Z', now, 1);
    expect(frames.map((f) => new Date(f.time * 1000).toISOString().slice(11, 16))).toEqual(['16:15', '16:30', '16:45', '17:00']);
    expect(frames[0].url).toContain('hrrr::REFD-F0375-0');
  });

  it('stops at the end of the HRRR run', () => {
    const now = Date.parse('2026-12-18T03:50:00Z') / 1000;
    const frames = hrrrFrames('2026-12-17T10:00:00Z', now, 3);
    expect(frames.every((f) => f.url.match(/F(\d{4})/)![1] <= '1080')).toBe(true);
  });

  it('fetches the US loop and future frames from IEM', async () => {
    stubFetch({ 'USCOMP/n0q_0.json': 'iem-n0q.json', 'hrrr/refd_0000.json': 'iem-hrrr.json' });
    const { getUSRadarFrames } = await freshImport<Mod>('../radar');
    const frames = await getUSRadarFrames();
    expect(frames.filter((f) => f.source === 'iem-radar')).toHaveLength(12);
    expect(frames.every((f, i) => i === 0 || f.time > frames[i - 1].time)).toBe(true);
  });

  it('keeps the radar loop when HRRR is down', async () => {
    stubFetch({ 'USCOMP/n0q_0.json': 'iem-n0q.json', 'hrrr/refd_0000.json': { status: 500 } });
    const { getUSRadarFrames } = await freshImport<Mod>('../radar');
    expect(await getUSRadarFrames()).toHaveLength(12);
  });

  it('reads RainViewer frames capped at zoom 7', async () => {
    stubFetch({ 'api.rainviewer.com': 'rainviewer.json' });
    const { getRainViewerFrames } = await freshImport<Mod>('../radar');
    const frames = await getRainViewerFrames();
    expect(frames.length).toBeGreaterThan(5);
    expect(frames.every((f) => f.maxZoom === 7 && f.url.startsWith('https://tilecache.rainviewer.com'))).toBe(true);
    expect(frames.at(-1)!.kind).toBe('now');
  });
});
