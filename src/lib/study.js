// Study helpers: progress, flashcard scheduling, practice tests, and the
// small calculations used by the live labs.
import { LESSONS, UNITS } from '../data/curriculum.js';

export const PASS_SHARE = 0.75;
export const MAX_BOX = 5;

export const emptyProgress = () => ({ completed: {}, best: {}, boxes: {}, lastLesson: null });

/** Records a quiz result; passing marks the lesson complete. */
export function recordQuiz(progress, lessonId, correct, total) {
  const share = total ? correct / total : 0;
  return {
    ...progress,
    best: { ...progress.best, [lessonId]: Math.max(progress.best[lessonId] ?? 0, share) },
    completed: share >= PASS_SHARE ? { ...progress.completed, [lessonId]: true } : progress.completed,
  };
}

export function unitProgress(progress, unit) {
  const done = unit.lessons.filter((id) => progress.completed[id]).length;
  return { done, total: unit.lessons.length };
}

export function overallProgress(progress) {
  const all = UNITS.flatMap((u) => u.lessons);
  return { done: all.filter((id) => progress.completed[id]).length, total: all.length };
}

/** The first lesson not yet completed, in course order. */
export function nextLesson(progress) {
  return UNITS.flatMap((u) => u.lessons).find((id) => !progress.completed[id]) ?? null;
}

/**
 * Leitner flashcards: a known card moves up a box, a missed card goes back
 * to box 1. Lower boxes come up first, so weak terms repeat most.
 */
export function reviewCard(boxes, term, knewIt) {
  const box = boxes[term] ?? 1;
  return { ...boxes, [term]: knewIt ? Math.min(MAX_BOX, box + 1) : 1 };
}

export function buildDeck(terms, boxes, size = 12, random = Math.random) {
  return [...terms]
    .map((t) => ({ ...t, box: boxes[t.term] ?? 1, r: random() }))
    .sort((a, b) => a.box - b.box || a.r - b.r)
    .slice(0, size);
}

export function shuffle(list, random = Math.random) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** A practice test drawn from the chosen lessons, with answer options shuffled. */
export function practiceTest(lessonIds, size = 10, random = Math.random) {
  const pool = lessonIds.flatMap((id) => LESSONS[id].quiz.map((q, k) => ({ ...q, id: `${id}-${k}`, lessonId: id })));
  return shuffle(pool, random)
    .slice(0, size)
    .map((q) => {
      const order = shuffle(q.options.map((_, i) => i), random);
      return { ...q, options: order.map((i) => q.options[i]), answer: order.indexOf(q.answer) };
    });
}

/** Dew point in °C from temperature (°C) and relative humidity (%), Magnus formula. */
export function dewPointC(tempC, rh) {
  if (!(rh > 0)) return null;
  const a = 17.625;
  const b = 243.04;
  const gamma = Math.log(rh / 100) + (a * tempC) / (b + tempC);
  return (b * gamma) / (a - gamma);
}

export function dewPointFeel(dewF) {
  if (dewF < 40) return 'dry';
  if (dewF < 55) return 'comfortable';
  if (dewF < 65) return 'a little sticky';
  if (dewF < 70) return 'muggy';
  return 'oppressive';
}
