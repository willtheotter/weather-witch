import { describe, expect, it } from 'vitest';
import { buildDeck, dewPointC, emptyProgress, nextLesson, overallProgress, practiceTest, recordQuiz, reviewCard } from './study.js';
import { ALL_TERMS, LESSONS, UNITS } from '../data/curriculum.js';

describe('curriculum', () => {
  it('lists every lesson in a unit and gives each a valid quiz', () => {
    const inUnits = UNITS.flatMap((u) => u.lessons);
    expect(inUnits.length).toBe(Object.keys(LESSONS).length);
    for (const id of inUnits) {
      const lesson = LESSONS[id];
      expect(lesson.quiz.length).toBeGreaterThanOrEqual(4);
      for (const q of lesson.quiz) {
        expect(q.answer >= 0 && q.answer < q.options.length).toBe(true);
      }
    }
    expect(ALL_TERMS.length).toBeGreaterThan(30);
  });
});

describe('progress', () => {
  it('completes a lesson only when the quiz passes', () => {
    let p = recordQuiz(emptyProgress(), 'oceans', 2, 4);
    expect(p.completed.oceans).toBe(undefined);
    p = recordQuiz(p, 'oceans', 3, 4);
    expect(p.completed.oceans).toBe(true);
    p = recordQuiz(p, 'oceans', 1, 4);
    expect(p.best.oceans).toBe(0.75);
    expect(overallProgress(p).done).toBe(1);
    expect(nextLesson(p)).toBe('air-and-layers');
  });
});

describe('flashcards', () => {
  it('moves cards between boxes', () => {
    let boxes = reviewCard({}, 'Dew point', true);
    expect(boxes['Dew point']).toBe(2);
    boxes = reviewCard(boxes, 'Dew point', false);
    expect(boxes['Dew point']).toBe(1);
  });
  it('puts weaker cards first', () => {
    const deck = buildDeck([{ term: 'A' }, { term: 'B' }], { A: 4, B: 1 }, 2);
    expect(deck[0].term).toBe('B');
  });
});

describe('practice tests', () => {
  it('keeps the right answer after shuffling options', () => {
    let seed = 7;
    const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const test = practiceTest(['oceans', 'air-pollution'], 8, random);
    expect(test).toHaveLength(8);
    for (const q of test) {
      const original = LESSONS[q.lessonId].quiz.find((x) => x.q === q.q);
      expect(q.options[q.answer]).toBe(original.options[original.answer]);
    }
  });
});

describe('dew point', () => {
  it('matches known values', () => {
    expect(Math.round(dewPointC(20, 50))).toBe(9);
    expect(Math.round(dewPointC(30, 100))).toBe(30);
    expect(dewPointC(20, 0)).toBeNull();
  });
});
