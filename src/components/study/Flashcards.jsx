import { useMemo, useState } from 'react';
import { ALL_TERMS } from '../../data/curriculum.js';
import { buildDeck, MAX_BOX, reviewCard } from '../../lib/study.js';

export default function Flashcards({ progress, setProgress }) {
  const [onlyCompleted, setOnlyCompleted] = useState(false);
  const [session, setSession] = useState(0);
  const [position, setPosition] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [tally, setTally] = useState({ known: 0, learning: 0 });

  const pool = onlyCompleted ? ALL_TERMS.filter((t) => progress.completed[t.lessonId]) : ALL_TERMS;
  // A new deck only when a session starts, so reviewing doesn't reshuffle it.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const deck = useMemo(() => buildDeck(pool, progress.boxes), [session, onlyCompleted]);
  const card = deck[position];
  const mastered = ALL_TERMS.filter((t) => (progress.boxes[t.term] ?? 1) >= 4).length;

  const restart = () => {
    setSession((s) => s + 1);
    setPosition(0);
    setRevealed(false);
    setTally({ known: 0, learning: 0 });
  };

  const answer = (knewIt) => {
    setProgress((p) => ({ ...p, boxes: reviewCard(p.boxes, card.term, knewIt) }));
    setTally((t) => (knewIt ? { ...t, known: t.known + 1 } : { ...t, learning: t.learning + 1 }));
    setRevealed(false);
    setPosition((i) => i + 1);
  };

  return (
    <div className="flashcards">
      <h2>Flashcards</h2>
      <p className="aside">
        Terms you miss come back sooner; terms you know move up and show less often. {mastered} of {ALL_TERMS.length} terms
        mastered.
      </p>
      <label className="toggle">
        <input
          type="checkbox"
          checked={onlyCompleted}
          onChange={(e) => {
            setOnlyCompleted(e.target.checked);
            setPosition(0);
            setRevealed(false);
          }}
        />
        Only terms from lessons I’ve completed
      </label>

      {deck.length === 0 ? (
        <p className="aside">Complete a lesson to study its terms here.</p>
      ) : card ? (
        <>
          <p className="aside">
            Card {position + 1} of {deck.length}
          </p>
          <button type="button" className={`flashcard ${revealed ? 'is-revealed' : ''}`} onClick={() => setRevealed((r) => !r)} aria-live="polite">
            <span className="flashcard-term">{card.term}</span>
            {revealed ? <span className="flashcard-definition">{card.definition}</span> : <span className="aside">Tap to see the definition</span>}
            <span className="flashcard-box" aria-label={`Level ${card.box} of ${MAX_BOX}`}>
              {'●'.repeat(card.box)}
              {'○'.repeat(MAX_BOX - card.box)}
            </span>
          </button>
          {revealed && (
            <div className="flashcard-actions">
              <button type="button" className="play" onClick={() => answer(true)}>
                I knew it
              </button>
              <button type="button" className="link-button" onClick={() => answer(false)}>
                Still learning
              </button>
            </div>
          )}
        </>
      ) : (
        <div className="quiz-result" role="status">
          <p>
            Session done: {tally.known} known, {tally.learning} still learning.
          </p>
          <button type="button" className="play" onClick={restart}>
            Study another set
          </button>
        </div>
      )}
    </div>
  );
}
