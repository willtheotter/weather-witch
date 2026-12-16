import { useEffect, useState } from 'react';

/**
 * Runs `fn` whenever `deps` change and ignores results from stale runs.
 *
 * `keepKey` (optional): while it stays the same, a re-run (such as the
 * periodic refresh) keeps the last data on screen instead of clearing it, and
 * a failed re-run keeps that data too (the failure goes in `refreshError`).
 * When `keepKey` changes (another place, other units), the old data is
 * dropped, since it would no longer match what the page is showing.
 */
export function useAsync(fn, deps, keepKey) {
  const [state, setState] = useState({ data: null, error: null, loading: true });

  useEffect(() => {
    let active = true;
    const keeps = (s) => keepKey !== undefined && s.key === keepKey && s.data != null;
    setState((s) => (keeps(s) ? { ...s, loading: true } : { data: null, error: null, loading: true, key: keepKey }));
    Promise.resolve()
      .then(fn)
      .then(
        (data) => active && setState({ data, error: null, loading: false, key: keepKey }),
        (error) =>
          active &&
          setState((s) =>
            keeps(s) ? { ...s, loading: false, refreshError: error } : { data: null, error, loading: false, key: keepKey }
          )
      );
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  return state;
}
