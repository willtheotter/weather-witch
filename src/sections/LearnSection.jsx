import { useState } from 'react';
import { LESSONS, SOURCES, UNITS } from '../data/curriculum.js';
import Breadcrumbs from '../components/Breadcrumbs.jsx';
import { usePersistentState } from '../hooks/usePersistentState.js';
import { emptyProgress, nextLesson, overallProgress, unitProgress } from '../lib/study.js';
import LessonView from '../components/study/LessonView.jsx';
import Glossary from '../components/study/Glossary.jsx';
import QuickGuides from '../components/study/QuickGuides.jsx';
import Flashcards from '../components/study/Flashcards.jsx';
import PracticeTest from '../components/study/PracticeTest.jsx';
import ForecastTimeline from '../components/ForecastTimeline.jsx';
import { localizeLesson } from '../data/curriculumLocal.js';
import { localeOf } from '../lib/locale.js';
import Icon from '../components/icons/Icon.jsx';

// Quickest first: one-minute guides, then the glossary, then the course.
const VIEWS = [
  { id: 'guides', label: 'Quick guides' },
  { id: 'glossary', label: 'Glossary' },
  { id: 'course', label: 'Lessons' },
  { id: 'flashcards', label: 'Flashcards' },
  { id: 'practice', label: 'Practice test' },
  { id: 'history', label: 'Forecasting history' },
  { id: 'sources', label: 'Further reading' },
];

export default function LearnSection({ place, units, weather, onNavigate, region, onOpenMap, initialView = 'guides', initialLesson = null }) {
  const [progress, setProgress] = usePersistentState('study-progress', emptyProgress);
  const [view, setView] = useState(initialView);
  const [lessonId, setLessonId] = useState(initialLesson && LESSONS[initialLesson] ? initialLesson : null);

  const open = (id) => {
    setLessonId(id);
    setView('course');
    setProgress((p) => ({ ...p, lastLesson: id }));
    window.scrollTo({ top: 0 });
  };

  const locale = localeOf(place, region);
  const titleOf = (id) => localizeLesson(id, LESSONS[id], locale).title;
  const overall = overallProgress(progress);
  const upNext = progress.lastLesson && !progress.completed[progress.lastLesson] ? progress.lastLesson : nextLesson(progress);

  const viewLabel = VIEWS.find((v) => v.id === view)?.label;
  const lessonUnit = lessonId && UNITS.find((u) => u.lessons.includes(lessonId));
  const trail = [
    { label: 'Learn', onClick: () => { setView('guides'); setLessonId(null); } },
    { label: viewLabel, onClick: () => setLessonId(null) },
    ...(view === 'course' && lessonId ? [{ label: lessonUnit?.title ?? 'Unit', onClick: () => setLessonId(null) }, { label: titleOf(lessonId) }] : []),
  ];

  return (
    <section className="learn" aria-label="Learn">
      <Breadcrumbs trail={trail} />
      <div className="segmented segmented-wrap" role="group" aria-label="Study view">
        {VIEWS.map((v) => (
          <button
            key={v.id}
            type="button"
            aria-pressed={view === v.id}
            onClick={() => {
              setView(v.id);
              if (v.id === 'course') setLessonId(null);
            }}
          >
            {v.label}
          </button>
        ))}
      </div>

      {view === 'course' && lessonId && (
        <LessonView
          lessonId={lessonId}
          progress={progress}
          setProgress={setProgress}
          onOpen={open}
          onBack={() => setLessonId(null)}
          place={place}
          units={units}
          weather={weather}
          onNavigate={onNavigate}
          region={region}
          onOpenMap={onOpenMap}
        />
      )}

      {view === 'course' && !lessonId && (
        <div className="course">
          <h2>Environmental science</h2>
          <p className="history-lead">
            Nine short lessons on how the air, water, oceans, climate, fire and living things work, each with a live lab using
            today’s real data for {place.name}.
          </p>
          <div className="course-progress">
            <span className="progress-bar" aria-hidden="true">
              <span style={{ width: `${(overall.done / overall.total) * 100}%` }} />
            </span>
            <span>
              {overall.done} of {overall.total} lessons complete
            </span>
            {upNext && (
              <button type="button" className="play" onClick={() => open(upNext)}>
                {overall.done === 0 && !progress.lastLesson ? 'Start the first lesson' : `Continue: ${titleOf(upNext)}`}
              </button>
            )}
          </div>

          {UNITS.map((unit) => {
            const p = unitProgress(progress, unit);
            return (
              <section key={unit.id} className="unit">
                <h3>
                  {unit.title} <span className="aside">{p.done}/{p.total}</span>
                </h3>
                <ol className="lesson-list">
                  {unit.lessons.map((id) => (
                    <li key={id}>
                      <button type="button" onClick={() => open(id)}>
                        <span className={`lesson-check ${progress.completed[id] ? 'is-done' : ''}`} aria-hidden="true">
                          {progress.completed[id] && <Icon name="check" size="0.9em" />}
                        </span>
                        <span className="lesson-title">{titleOf(id)}</span>
                        <span className="aside">
                          {LESSONS[id].minutes} min
                          {progress.best[id] !== undefined && `, best quiz ${Math.round(progress.best[id] * 100)}%`}
                          {progress.completed[id] && <span className="visually-hidden">, completed</span>}
                        </span>
                      </button>
                    </li>
                  ))}
                </ol>
              </section>
            );
          })}

          <button
            type="button"
            className="link-button"
            onClick={() => {
              if (window.confirm('Reset all lesson progress, quiz scores and flashcard levels?')) setProgress(emptyProgress());
            }}
          >
            Reset progress
          </button>
          <p className="aside">Progress is saved on this device.</p>
        </div>
      )}

      {view === 'guides' && <QuickGuides onNavigate={onNavigate} onOpenLesson={open} />}
      {view === 'flashcards' && <Flashcards progress={progress} setProgress={setProgress} />}
      {view === 'practice' && <PracticeTest progress={progress} />}
      {view === 'history' && <ForecastTimeline />}
      {view === 'glossary' && <Glossary onOpen={open} />}
      {view === 'sources' && (
        <div className="sources">
          <h2>Further reading</h2>
          <p className="aside">Free, reliable resources from the agencies whose data powers Weather Witch.</p>
          <ul className="source-list">
            {SOURCES.map((s) => (
              <li key={s.url}>
                <a href={s.url} target="_blank" rel="noreferrer">
                  {s.label}
                </a>
              </li>
            ))}
          </ul>
          <p>
            The Environment page’s <button type="button" className="link-button" onClick={() => onNavigate('earth')}>How it works</button>{' '}
            section has short explainers on your region’s winds and storms, El Niño, atmospheric rivers and more.
          </p>
        </div>
      )}
    </section>
  );
}
