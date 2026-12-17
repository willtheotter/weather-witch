import { useState, useSyncExternalStore } from 'react';
import { getAllStatus, subscribeStatus } from '../data/providers/core/status';
import { listWords, sourceNotices } from '../data/providers/core/notices';

// Failures from earlier visits aren't news; only this visit's count.
const VISIT_START = Date.now();

/**
 * One quiet line when a data source fails: "Couldn't load earthquakes and
 * tides. Everything else is up to date." Each part of the page still says
 * what it can; this makes sure a blank tile never goes unexplained.
 */
export default function SourceNotices() {
  const store = useSyncExternalStore(subscribeStatus, getAllStatus);
  const [dismissed, setDismissed] = useState({});
  const notices = sourceNotices(store, VISIT_START, dismissed);
  if (!notices.length) return null;

  const failed = notices.filter((n) => n.kind === 'failed').map((n) => n.label);
  const saved = notices.filter((n) => n.kind === 'saved').map((n) => n.label);
  const dismiss = () => setDismissed((d) => ({ ...d, ...Object.fromEntries(notices.map((n) => [n.id, store[n.id].lastFailure])) }));

  return (
    <div className="source-notice" role="status">
      <p>
        <span aria-hidden="true">✦ </span>
        {failed.length > 0 && <>Couldn’t load {listWords(failed)} just now. </>}
        {saved.length > 0 && <>Showing a saved copy of {listWords(saved)}. </>}
        Everything else is fine; switching pages or searching again will retry.
      </p>
      <button type="button" className="link-button" onClick={dismiss}>
        Dismiss
      </button>
    </div>
  );
}
