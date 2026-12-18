import { useEffect, useMemo, useState } from 'react';
import { API_SOURCES, CATEGORY_LABEL, ROUTE_LABEL, sourceStats } from '../data/apiSources';
import { FLOW_STEPS, INTRO, LESSONS } from '../data/caseStudy';
import { dataFlowSvg } from '../data/dataFlow';
import { ago, cardStatus, STATE_LABEL } from '../data/sourceStatus';
import { getStatus, subscribeStatus } from '../data/providers/core/status';
import { checkAll, CHECKS } from './data/checks.js';
import './data/data.css';

const KEY_LABEL = { none: 'None', secret: 'Yes, kept in our Worker', optional: 'Optional (raises the limit)' };
const checkedOn = (iso) => new Date(`${iso}T12:00:00`).toLocaleDateString([], { day: 'numeric', month: 'long', year: 'numeric' });

/** Re-renders when any provider's status changes. */
function useStatusTick() {
  const [tick, setTick] = useState(0);
  useEffect(() => subscribeStatus(() => setTick((t) => t + 1)), []);
  // The "3 minutes ago" text ages too.
  useEffect(() => {
    const id = setInterval(() => setTick((t) => t + 1), 60000);
    return () => clearInterval(id);
  }, []);
  return tick;
}

function StatusLine({ status }) {
  const { state, at, error } = status;
  let detail = '';
  if (state === 'ok' || state === 'stale') detail = `, last answered ${ago(at)}`;
  if (state === 'down') detail = `, ${ago(at)}${error ? `: ${error}` : ''}`;
  return (
    <p className={`api-status api-status-${state}`}>
      <span className="api-dot" aria-hidden="true" />
      <span>
        <strong>{STATE_LABEL[state]}</strong>
        {detail}
      </span>
    </p>
  );
}

function SourceCard({ source: s, status }) {
  return (
    <article className="api-card" aria-labelledby={`api-${s.id}`}>
      <header className="api-card-head">
        <h4 id={`api-${s.id}`}>
          <a href={s.homepage} target="_blank" rel="noreferrer">
            {s.name}
          </a>
        </h4>
        <p className="api-org">{s.org}</p>
        <StatusLine status={status} />
      </header>
      <p>{s.uses}</p>
      <dl className="api-facts">
        <div>
          <dt>Used on</dt>
          <dd>{s.pages.join(', ')}</dd>
        </div>
        <div>
          <dt>How we reach it</dt>
          <dd>{ROUTE_LABEL[s.route]}</dd>
        </div>
        <div>
          <dt>Key</dt>
          <dd>{KEY_LABEL[s.key]}</dd>
        </div>
        <div>
          <dt>Free limit</dt>
          <dd>{s.limit}</dd>
        </div>
        <div>
          <dt>We keep answers for</dt>
          <dd>{s.cache}</dd>
        </div>
        <div>
          <dt>License</dt>
          <dd>{s.license}</dd>
        </div>
        {s.credit && (
          <div>
            <dt>Credit</dt>
            <dd>{s.credit}</dd>
          </div>
        )}
      </dl>
      {s.note && <p className="aside">{s.note}</p>}
      <p className="api-terms">
        <a href={s.terms} target="_blank" rel="noreferrer">
          Terms and limits<span className="visually-hidden"> for {s.name}</span>
        </a>{' '}
        · {s.checked ? `checked ${checkedOn(s.checked)}` : 'not confirmed: the page needed a login or JavaScript we couldn’t read'}
      </p>
    </article>
  );
}

/**
 * APIs & Data: every outside source, how requests reach it, its free limits
 * and terms, a status dot from this browser's own recent fetches, and what
 * building on free data taught us. Renders from src/data/apiSources.ts.
 */
export default function DataSection({ place, units }) {
  useStatusTick();
  const [checking, setChecking] = useState(null); // null | { done, total }
  const [result, setResult] = useState('');
  const stats = sourceStats();
  const svg = useMemo(() => dataFlowSvg(API_SOURCES, 'wide') + dataFlowSvg(API_SOURCES, 'tall'), []);
  const statuses = API_SOURCES.map((s) => [s, cardStatus(s, getStatus)]);
  const working = statuses.filter(([, st]) => st.state === 'ok').length;
  const failing = statuses.filter(([, st]) => st.state === 'down').map(([s]) => s.name);
  const categories = Object.keys(CATEGORY_LABEL);

  const runChecks = async () => {
    let done = 0;
    setChecking({ done, total: Object.keys(CHECKS).length });
    setResult('');
    await checkAll(place, units, () => setChecking({ done: ++done, total: Object.keys(CHECKS).length }));
    setChecking(null);
    const now = API_SOURCES.map((s) => cardStatus(s, getStatus).state);
    const down = now.filter((x) => x === 'down').length;
    setResult(`Checked. ${now.filter((x) => x === 'ok').length} sources working${down ? `, ${down} failing` : ''}.`);
  };

  return (
    <div className="data-page">
      <section aria-labelledby="data-title">
        <h2 id="data-title">APIs &amp; Data</h2>
        {INTRO.map((p) => (
          <p key={p.slice(0, 20)} className={p === INTRO[0] ? 'history-lead' : undefined}>
            {p}
          </p>
        ))}
        <ul className="data-stats" aria-label="At a glance">
          <li>
            <strong>{stats.total}</strong> sources from {stats.orgs} organizations
          </li>
          <li>
            <strong>{stats.browser}</strong> straight from your browser
          </li>
          <li>
            <strong>{stats.worker}</strong> through our Worker
          </li>
          <li>
            <strong>{stats.tiles}</strong> as map tiles, <strong>{stats.database}</strong> preloaded
          </li>
          <li>
            <strong>{stats.keyed}</strong> need keys, and the keys never leave the Worker
          </li>
        </ul>
      </section>

      <section aria-labelledby="data-flow">
        <h2 id="data-flow">How the data flows</h2>
        <figure className="data-flow">
          <div className="data-flow-scroll" dangerouslySetInnerHTML={{ __html: svg }} />
          <figcaption className="visually-hidden">The steps below describe the diagram.</figcaption>
        </figure>
        <ol className="data-flow-steps">
          {FLOW_STEPS.map((s) => (
            <li key={s.slice(0, 24)}>{s}</li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="data-sources">
        <h2 id="data-sources">Every source</h2>
        <div className="data-check">
          <p>
            Each dot shows how that source last answered <em>this browser</em>, from pages you’ve opened here.{' '}
            {working} of {API_SOURCES.length} have answered in the last day
            {failing.length ? `; failing now: ${failing.join(', ')}` : ''}.
          </p>
          <button type="button" onClick={runChecks} disabled={Boolean(checking)}>
            {checking ? `Checking… ${checking.done} of ${checking.total}` : 'Check now'}
          </button>
          <p className="aside">Check now asks each source that has a light request once, using cached answers where they’re still fresh.</p>
          <p role="status" className="data-check-result">
            {result}
          </p>
        </div>
        <nav aria-label="Source groups" className="data-jump">
          {categories.map((c) => (
            <a key={c} href={`#api-group-${c}`}>
              {CATEGORY_LABEL[c]}
            </a>
          ))}
        </nav>
        {categories.map((c) => (
          <section key={c} aria-labelledby={`api-group-${c}`} className="api-group">
            <h3 id={`api-group-${c}`} tabIndex={-1}>
              {CATEGORY_LABEL[c]}
            </h3>
            <ul className="api-cards">
              {statuses
                .filter(([s]) => s.category === c)
                .map(([s, st]) => (
                  <li key={s.id}>
                    <SourceCard source={s} status={st} />
                  </li>
                ))}
            </ul>
          </section>
        ))}
      </section>

      <section aria-labelledby="data-lessons">
        <h2 id="data-lessons">Lessons learned</h2>
        <ol className="data-lessons">
          {LESSONS.map((l) => (
            <li key={l.title}>
              <h3>{l.title}</h3>
              <p>{l.body}</p>
            </li>
          ))}
        </ol>
      </section>

      <p className="aside">
        Forecasts are model output, not official warnings: for decisions that matter, follow your local weather service and
        emergency officials.
      </p>
    </div>
  );
}
