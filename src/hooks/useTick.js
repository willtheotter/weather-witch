import { useEffect, useState } from 'react';

/**
 * A counter that goes up every `ms` while the page is visible, and once more
 * when the page becomes visible again. Use it as a dependency to refetch.
 */
export function useTick(ms) {
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let id = null;
    const start = () => {
      if (id === null) id = setInterval(() => setTick((n) => n + 1), ms);
    };
    const stop = () => {
      clearInterval(id);
      id = null;
    };
    const onVisibility = () => {
      if (document.hidden) stop();
      else {
        setTick((n) => n + 1);
        start();
      }
    };
    if (!document.hidden) start();
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      stop();
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [ms]);
  return tick;
}
