import { useState } from 'react';

/** Multiple-choice quiz with instant feedback. Calls onFinish(correct, total) once all are answered. */
export default function Quiz({ questions, onFinish, title = 'Check your understanding', lessonQuiz = true }) {
  const [answers, setAnswers] = useState({});
  const [round, setRound] = useState(0);
  const answered = Object.keys(answers).length;
  const correct = questions.filter((q, i) => answers[i] === q.answer).length;
  const done = answered === questions.length;

  const choose = (i, option) => {
    if (answers[i] !== undefined) return;
    const next = { ...answers, [i]: option };
    setAnswers(next);
    if (Object.keys(next).length === questions.length) {
      onFinish?.(questions.filter((q, k) => next[k] === q.answer).length, questions.length);
    }
  };

  return (
    <section className="quiz" aria-label={title}>
      <h3>{title}</h3>
      <ol className="quiz-list">
        {questions.map((q, i) => {
          const picked = answers[i];
          return (
            <li key={`${round}-${q.q}`}>
              <fieldset>
                <legend>{q.q}</legend>
                {q.options.map((option, k) => {
                  const state =
                    picked === undefined ? '' : k === q.answer ? 'quiz-right' : k === picked ? 'quiz-wrong' : 'quiz-muted';
                  return (
                    <label key={option} className={`quiz-option ${state}`}>
                      <input
                        type="radio"
                        name={`q-${round}-${i}`}
                        checked={picked === k}
                        disabled={picked !== undefined}
                        onChange={() => choose(i, k)}
                      />
                      {option}
                    </label>
                  );
                })}
                {picked !== undefined && (
                  <p className={`quiz-feedback ${picked === q.answer ? 'is-right' : 'is-wrong'}`} role="status">
                    <strong>{picked === q.answer ? 'Correct.' : 'Not quite.'}</strong> {q.why}
                  </p>
                )}
              </fieldset>
            </li>
          );
        })}
      </ol>
      {done && (
        <div className="quiz-result" role="status">
          <p>
            You got {correct} of {questions.length}.{' '}
            {lessonQuiz && (correct / questions.length >= 0.75 ? 'Lesson complete.' : 'Get 3 out of 4 to complete the lesson.')}
          </p>
          <button
            type="button"
            className="link-button"
            onClick={() => {
              setAnswers({});
              setRound((r) => r + 1);
            }}
          >
            Try again
          </button>
        </div>
      )}
    </section>
  );
}
