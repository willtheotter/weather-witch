import { describe, expect, it } from 'vitest';
import { REPLAY_CREDITS, REPLAY_EVENTS, analysisTime, firesBy, radarTiles, replayFrames } from './replayEvents.js';

describe('storm replay events', () => {
  it('has two or three Los Angeles–area events, each with a story, charts and layers', () => {
    expect(REPLAY_EVENTS.length).toBeGreaterThanOrEqual(2);
    expect(REPLAY_EVENTS.length).toBeLessThanOrEqual(3);
    for (const e of REPLAY_EVENTS) {
      expect(e.story.length).toBeGreaterThan(0);
      expect(e.watch).toMatch(/^Watch/);
      expect(e.charts.length).toBeGreaterThan(0);
      expect(Number.isNaN(Date.parse(e.start))).toBe(false);
      expect(new Set(REPLAY_EVENTS.map((x) => x.id)).size).toBe(REPLAY_EVENTS.length);
    }
  });

  it('credits every source it draws on', () => {
    const labels = REPLAY_CREDITS.map((c) => c.label);
    expect(labels).toEqual(expect.arrayContaining(['Radar', 'Fronts', 'Fire detections', 'Charts']));
  });

  it('makes one frame per hour', () => {
    const frames = replayFrames({ start: '2025-01-07T08:00:00Z', hours: 3 });
    expect(frames.map((t) => new Date(t).toISOString())).toEqual(['2025-01-07T08:00:00.000Z', '2025-01-07T09:00:00.000Z', '2025-01-07T10:00:00.000Z']);
  });

  it('snaps to the 3-hourly surface analysis at or before a time', () => {
    expect(new Date(analysisTime(Date.parse('2025-01-07T08:59:00Z'))).toISOString()).toBe('2025-01-07T06:00:00.000Z');
    expect(new Date(analysisTime(Date.parse('2025-01-07T09:00:00Z'))).toISOString()).toBe('2025-01-07T09:00:00.000Z');
  });

  it('asks the radar archive for the frame time', () => {
    expect(radarTiles(Date.parse('2024-02-05T12:00:00Z'))).toContain('time=2024-02-05T12:00:00Z');
    expect(radarTiles(0)).toContain('{bbox-epsg-3857}');
  });

  it('shows only fire detections already seen', () => {
    const d = [
      { date: '2025-01-07', time: '19:00' },
      { date: '2025-01-08', time: '03:00' },
    ];
    expect(firesBy(d, Date.parse('2025-01-07T20:00:00Z'))).toHaveLength(1);
    expect(firesBy(d, Date.parse('2025-01-08T03:00:00Z'))).toHaveLength(2);
    expect(firesBy(undefined, 0)).toEqual([]);
  });
});
