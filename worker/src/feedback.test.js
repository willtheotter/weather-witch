import { describe, expect, it } from 'vitest';
import { cleanFeedback, MAX_MESSAGE } from './feedback.js';

describe('cleanFeedback', () => {
  it('keeps a valid message and trims it', () => {
    expect(cleanFeedback({ topic: 'idea', message: '  Add tides for lakes  ', contact: ' me@example.com ' })).toEqual({
      topic: 'idea',
      message: 'Add tides for lakes',
      contact: 'me@example.com',
    });
  });

  it('files unknown topics under other and drops an empty contact', () => {
    expect(cleanFeedback({ topic: 'hack', message: 'Hello there' })).toEqual({ topic: 'other', message: 'Hello there', contact: null });
  });

  it('asks for a message when it is empty or too long', () => {
    expect(() => cleanFeedback({ message: '  ' })).toThrow(/write a message/);
    expect(() => cleanFeedback({ message: 'x'.repeat(MAX_MESSAGE + 1) })).toThrow(/under/);
    expect(() => cleanFeedback(null)).toThrow(/Invalid/);
  });

  it('flags the honeypot as spam', () => {
    expect(cleanFeedback({ message: 'Buy now', website: 'http://spam.example' })).toEqual({ spam: true });
  });
});
