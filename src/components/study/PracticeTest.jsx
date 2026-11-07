import { useState } from 'react';
import { LESSONS, UNITS } from '../../data/curriculum.js';
import { practiceTest } from '../../lib/study.js';
import Quiz from './Quiz.jsx';

export default function PracticeTest({ progress }) {
  const completed = UNITS.flatMap((u) => u.lessons).filter((id) => progress.completed[id]);
  const [scope, setScope] = useState(completed.length ? 'completed' : 'all');
  const [test, setTest] = useState(null);
  const [result, setResult] = useState(null);

  const start = () => {
    const ids = scope === 'completed' && completed.length ? completed : Object.keys(LESSONS);
    setTest({ id: Date.now(), questions: practiceTest(ids, 10) });
    setResult(null);
  };

  return (
    <div className="practice">
      <h2>Practice test</h2>
      <p className="aside">Ten questions drawn at random, with answers in a new order each time.</p>
      <div className="date-row">
        <label>
          Questions from
          <select value={scope} onChange={(e) => setScope(e.target.value)}>
            <option value="all">All lessons</option>
            <option value="completed" disabled={!completed.length}>
              Lessons I’ve completed ({completed.length})
            </option>
          </select>
        </label>
        <button type="button" className="play" onClick={start}>
          {test ? 'Start a new test' : 'Start the test'}
        </button>
      </div>
      {test && <Quiz key={test.id} lessonQuiz={false} title="Practice test" questions={test.questions} onFinish={(c, t) => setResult({ c, t })} />}
      {result && (
        <p className="history-lead">
          Score: {Math.round((result.c / result.t) * 100)}%. Review any lesson where you missed a question, then try a new test.
        </p>
      )}
    </div>
  );
}
