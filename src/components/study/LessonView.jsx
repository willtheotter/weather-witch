import { LESSONS, UNITS } from '../../data/curriculum.js';
import { recordQuiz } from '../../lib/study.js';
import LiveLab from './LiveLab.jsx';
import Quiz from './Quiz.jsx';
import { localizeLesson } from '../../data/curriculumLocal.js';
import { localeOf } from '../../lib/locale.js';

export default function LessonView({ lessonId, progress, setProgress, onOpen, onBack, place, units, weather, onNavigate, region, onOpenMap }) {
  // The lesson as it reads for this place: LA keeps the original, others get local examples.
  const locale = localeOf(place, region);
  const lesson = localizeLesson(lessonId, LESSONS[lessonId], locale);
  const titleOf = (id) => localizeLesson(id, LESSONS[id], locale).title;
  const order = UNITS.flatMap((u) => u.lessons);
  const index = order.indexOf(lessonId);
  const unit = UNITS.find((u) => u.lessons.includes(lessonId));
  const done = Boolean(progress.completed[lessonId]);

  return (
    <article className="lesson">
      <button type="button" className="link-button" onClick={onBack}>
        All lessons
      </button>
      <p className="lesson-meta">
        {unit.title}, lesson {unit.lessons.indexOf(lessonId) + 1} of {unit.lessons.length}. About {lesson.minutes} minutes.
        {done && ' Completed.'}
      </p>
      <h2>{lesson.title}</h2>

      <h3>You’ll be able to</h3>
      <ul className="objectives">
        {lesson.objectives.map((o) => (
          <li key={o}>{o}</li>
        ))}
      </ul>

      {lesson.sections.map((s) => (
        <section key={s.heading} className="lesson-section">
          <h3>{s.heading}</h3>
          <p>{s.text}</p>
        </section>
      ))}

      <LiveLab lab={lesson.lab} place={place} units={units} weather={weather} onNavigate={onNavigate} region={region} onOpenMap={onOpenMap} />

      <h3>Key terms</h3>
      <dl className="terms">
        {lesson.terms.map((t) => (
          <div key={t.term}>
            <dt>{t.term}</dt>
            <dd>{t.definition}</dd>
          </div>
        ))}
      </dl>

      <Quiz
        key={lessonId}
        questions={lesson.quiz}
        onFinish={(correct, total) => setProgress((p) => recordQuiz({ ...p, lastLesson: lessonId }, lessonId, correct, total))}
      />

      <nav className="lesson-nav" aria-label="Lesson navigation">
        {index > 0 && (
          <button type="button" className="link-button" onClick={() => onOpen(order[index - 1])}>
            Previous: {titleOf(order[index - 1])}
          </button>
        )}
        {index < order.length - 1 && (
          <button type="button" className="play" onClick={() => onOpen(order[index + 1])}>
            Next: {titleOf(order[index + 1])}
          </button>
        )}
      </nav>
    </article>
  );
}
