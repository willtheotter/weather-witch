import { useEffect, useState } from 'react';

/**
 * A map setting kept in localStorage under its own key ("ww.map.basemap"),
 * so choices survive reloads and the switch to the new map. `override`
 * (say, from a shared link) wins over the stored value at first.
 */
export function useMapSetting(key, initial, override) {
  const [value, setValue] = useState(() => {
    if (override !== undefined) return override;
    try {
      const raw = localStorage.getItem(key);
      return raw === null ? initial : JSON.parse(raw);
    } catch {
      return initial;
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // Private browsing or storage full: the choice just won't persist.
    }
  }, [key, value]);
  return [value, setValue];
}
