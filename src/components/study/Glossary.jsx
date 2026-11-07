import { useState } from 'react';
import { ALL_TERMS } from '../../data/curriculum.js';

export default function Glossary({ onOpen }) {
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();
  const terms = q ? ALL_TERMS.filter((t) => t.term.toLowerCase().includes(q) || t.definition.toLowerCase().includes(q)) : ALL_TERMS;

  return (
    <div className="glossary">
      <h2>Glossary</h2>
      <label className="glossary-search">
        <span className="visually-hidden">Search terms</span>
        <input type="search" placeholder="Search terms" value={query} onChange={(e) => setQuery(e.target.value)} />
      </label>
      {terms.length === 0 ? (
        <p className="aside">No terms match “{query}”.</p>
      ) : (
        <dl className="terms">
          {terms.map((t) => (
            <div key={`${t.lessonId}-${t.term}`}>
              <dt>{t.term}</dt>
              <dd>
                {t.definition}{' '}
                <button type="button" className="link-button" onClick={() => onOpen(t.lessonId)}>
                  From: {t.lessonTitle}
                </button>
              </dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  );
}
