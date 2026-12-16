import { useEffect, useRef } from 'react';

/**
 * Keyboard shortcuts for the map. `handlers` maps a key ("1", "ArrowLeft",
 * "Escape", "?") to a function. Ignored while typing in a field.
 */
export function useShortcuts(handlers, enabled = true, isActive = () => true) {
  const latest = useRef({ handlers, isActive });
  latest.current = { handlers, isActive };
  useEffect(() => {
    if (!enabled) return undefined;
    const onKey = (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const tag = e.target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || e.target?.isContentEditable) return;
      if (!latest.current.isActive()) return;
      const fn = latest.current.handlers[e.key];
      if (fn) {
        e.preventDefault();
        fn(e);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [enabled]);
}
