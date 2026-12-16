import { useState } from 'react';
import { friendlyError } from '../api/errors.js';

const LINES = [
  'Consulting the crystal ball…',
  'Reading the tea leaves…',
  'Asking the clouds…',
  'Stirring the cauldron…',
  'Gazing into the mist…',
  'Checking the almanac…',
];

/** A loading line with a gently pulsing moon. Pass children to say what's loading. */
export function Loading({ children }) {
  const [line] = useState(() => LINES[Math.floor(Math.random() * LINES.length)]);
  return (
    <p className="status status-loading" role="status">
      <span className="status-moon" aria-hidden="true">
        ☾
      </span>{' '}
      {children ?? line}
    </p>
  );
}

/** What went wrong, in plain words, and what to try. */
export function ErrorNote({ error, what }) {
  return (
    <p className="status status-error" role="alert">
      <span aria-hidden="true">✦</span> The sky went quiet: couldn’t load {what}, because {friendlyError(error)}. Check your
      connection, then switch pages or search again to retry.
    </p>
  );
}

/** For "nothing here" states that aren't errors. */
export function Empty({ children, glyph = '☽' }) {
  return (
    <p className="status status-empty">
      <span aria-hidden="true">{glyph}</span> {children}
    </p>
  );
}
