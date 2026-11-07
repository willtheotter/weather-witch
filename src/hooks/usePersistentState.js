import { useEffect, useState } from 'react';

/** useState that survives reloads via localStorage. */
export function usePersistentState(key, initial) {
  const [value, setValue] = useState(() => {
    try {
      const raw = localStorage.getItem(`ww:${key}`);
      return raw === null ? (typeof initial === 'function' ? initial() : initial) : JSON.parse(raw);
    } catch {
      return typeof initial === 'function' ? initial() : initial;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(`ww:${key}`, JSON.stringify(value));
    } catch {
      // Storage blocked; keep working in memory.
    }
  }, [key, value]);

  return [value, setValue];
}
