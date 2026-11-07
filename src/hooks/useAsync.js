import { useEffect, useState } from 'react';

/** Runs `fn` whenever `deps` change and ignores results from stale runs. */
export function useAsync(fn, deps) {
  const [state, setState] = useState({ data: null, error: null, loading: true });

  useEffect(() => {
    let active = true;
    setState({ data: null, error: null, loading: true });
    Promise.resolve()
      .then(fn)
      .then(
        (data) => active && setState({ data, error: null, loading: false }),
        (error) => active && setState({ data: null, error, loading: false })
      );
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  return state;
}
