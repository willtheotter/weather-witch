import { describe, expect, it } from 'vitest';
import { dismissedRecently } from './installPrompt.js';
import { savedAtText } from '../components/OfflineNote.jsx';

const store = (value) => ({ getItem: () => value });

describe('install prompt', () => {
  it('stays quiet for 30 days after Not now', () => {
    const now = Date.parse('2026-12-18T12:00:00Z');
    expect(dismissedRecently(now, store(String(now - 29 * 864e5)))).toBe(true);
    expect(dismissedRecently(now, store(String(now - 31 * 864e5)))).toBe(false);
    expect(dismissedRecently(now, store(null))).toBe(false);
  });
});

describe('offline note', () => {
  it('gives a time today, and a day for older copies', () => {
    const now = new Date(2026, 11, 18, 18, 0).getTime();
    expect(savedAtText(new Date(2026, 11, 18, 15, 10).getTime(), now)).toMatch(/3:10/);
    expect(savedAtText(new Date(2026, 11, 17, 15, 10).getTime(), now)).toMatch(/Dec.*17|17.*Dec/);
  });
});
