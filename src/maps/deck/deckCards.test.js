import { describe, expect, it } from 'vitest';
import { CARD_SOURCES, LAYER_CARDS, deckCards } from './deckCards.js';
import { ALL_LAYERS } from '../layers.js';

describe('Data Deck cards', () => {
  it('follows the panel order, not the order layers were turned on', () => {
    expect(deckCards(['temperature', 'rain'])).toEqual(['precip', 'temperature', 'humidity']);
  });

  it('shows a shared data type once', () => {
    expect(deckCards(['rain', 'alerts', 'reports', 'fronts', 'severe'])).toEqual(['precip', 'pressure', 'alerts', 'reports']);
    expect(deckCards(['wind', 'fronts'])).toEqual(['wind', 'pressure']);
  });

  it('charts terrain when the map shows nothing else', () => {
    expect(deckCards([])).toEqual(['profile']);
    expect(deckCards(['none'])).toEqual(['profile']);
  });

  it('knows every layer, and the source of every card', () => {
    for (const l of ALL_LAYERS) if (l.id !== 'none') expect(LAYER_CARDS[l.id], l.id).toBeDefined();
    for (const id of new Set(Object.values(LAYER_CARDS).flat())) expect(CARD_SOURCES[id], id).toBeDefined();
  });
});
